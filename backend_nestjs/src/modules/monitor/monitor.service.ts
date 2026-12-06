/**
 * @file monitor.service.ts
 * @description 系统监控服务 - 采集服务器状态与应用信息
 *
 * 【数据来源】
 * - CPU/内存/负载/系统:Node 内置 os 模块
 * - 磁盘:fs.statfsSync(跨平台,Node 18+)
 * - 应用信息:package.json、process、Prisma(查数据库版本)
 * - 无第三方依赖
 */

import { Inject, Injectable, BadRequestException } from '@nestjs/common';
import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';
import Redis from 'ioredis';
import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import { OnlineUserQueryDto } from './dto/online-user-query.dto';
import { CacheKeysQueryDto } from './dto/cache-keys-query.dto';
import { REDIS_CLIENT } from '../../config/redis.config';
import {
  CACHE_KEY_PREFIXES,
  CACHE_VALUE_PREVIEW_LENGTH,
} from '../../common/constants/cache.constants';

/** 服务器状态 */
export interface ServerInfo {
  cpu: { usage: number };
  memory: { total: number; used: number; usage: number };
  disk: { total: number; used: number; usage: number };
  loadAvg: number[];
  platform: string;
  arch: string;
  hostname: string;
  uptime: number;
}

/** 应用信息 */
export interface AppInfo {
  name: string;
  version: string;
  nodeVersion: string;
  env: string;
  port: string;
  dbType: string;
  dbVersion: string;
  startTime: string;
  runtime: number;
  runtimeText: string;
}

/**
 * 应用启动时刻(模块加载时记录,近似应用启动)。
 * 放在模块作用域而非服务实例字段,保证 runtime 始终相对启动时刻计算。
 */
const APP_START_TIME = Date.now();

/** 字节 → GB */
function toGB(bytes: number): number {
  return Number((bytes / 1024 / 1024 / 1024).toFixed(2));
}

/** 秒 → 可读运行时长 */
function formatDuration(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return [d && `${d}天`, h && `${h}时`, m && `${m}分`, `${s}秒`]
    .filter(Boolean)
    .join(' ');
}

/**
 * 系统监控服务
 */
@Injectable()
export class MonitorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenStore: TokenStoreService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  /**
   * 在线用户分页列表
   *
   * SCAN 汇总在线会话（量级=在线用户数），username 过滤后按登录时间倒序内存分页。
   */
  async getOnlineUserList(query: OnlineUserQueryDto) {
    const { pageNum = 1, pageSize = 10, username } = query;
    const all = await this.tokenStore.listSessions();
    const filtered = username
      ? all.filter((s) => s.username.includes(username))
      : all;
    filtered.sort((a, b) => b.loginTime.localeCompare(a.loginTime));
    const start = (pageNum - 1) * pageSize;
    const list = filtered.slice(start, start + pageSize);
    return {
      code: 200,
      message: 'success',
      data: { list, total: filtered.length, pageNum, pageSize },
    };
  }

  /**
   * 强制下线（删除会话 token 与信息，守卫比对后立即失效）
   */
  async forceLogout(userId: string) {
    await this.tokenStore.removeSession(userId);
    return { code: 200, message: '强退成功', data: null };
  }

  /**
   * 缓存概览:Redis 运行信息 + 白名单前缀的 key 计数
   */
  async getCacheInfo() {
    const [info, dbSize] = await Promise.all([
      this.redis.info(),
      this.redis.dbsize(),
    ]);

    // 解析 info 文本(段落按 \r\n 分节,行格式 key:value)
    const parsed: Record<string, string> = {};
    for (const line of info.split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx > 0 && !line.startsWith('#')) {
        parsed[line.slice(0, idx)] = line.slice(idx + 1);
      }
    }
    const hits = Number(parsed.keyspace_hits ?? 0);
    const misses = Number(parsed.keyspace_misses ?? 0);
    const hitRate =
      hits + misses > 0 ? Math.round((hits / (hits + misses)) * 100) : 0;

    const prefixes: { prefix: string; count: number }[] = [];
    for (const prefix of CACHE_KEY_PREFIXES) {
      prefixes.push({
        prefix,
        count: (await this.scanPrefixedKeys(prefix)).length,
      });
    }

    return {
      code: 200,
      message: 'success',
      data: {
        redisVersion: parsed.redis_version ?? '',
        connectedClients: Number(parsed.connected_clients ?? 0),
        usedMemory: parsed.used_memory_human ?? '',
        usedMemoryPeak: parsed.used_memory_peak_human ?? '',
        maxMemory: parsed.maxmemory_human ?? '',
        dbSize,
        keyspaceHits: hits,
        keyspaceMisses: misses,
        hitRate,
        prefixes,
      },
    };
  }

  /**
   * 指定前缀的 key 列表(白名单校验,SCAN + TTL + 值预览,按 key 名排序内存分页)
   */
  async getCacheKeys(query: CacheKeysQueryDto) {
    const { prefix, pageNum = 1, pageSize = 10 } = query;
    if (!CACHE_KEY_PREFIXES.some((p) => prefix.startsWith(p))) {
      throw new BadRequestException('仅允许查看已知业务缓存前缀');
    }

    const keys = (await this.scanPrefixedKeys(prefix)).sort();
    const start = (pageNum - 1) * pageSize;
    const pageKeys = keys.slice(start, start + pageSize);

    const list: { key: string; type: string; ttl: number; value: string }[] =
      [];
    for (const key of pageKeys) {
      const type = await this.redis.type(key);
      const ttl = await this.redis.ttl(key);
      let value: string;
      if (type === 'hash') {
        const hash = await this.redis.hgetall(key);
        value = JSON.stringify(hash);
      } else {
        value = (await this.redis.get(key)) ?? '';
      }
      if (value.length > CACHE_VALUE_PREVIEW_LENGTH) {
        value = `${value.slice(0, CACHE_VALUE_PREVIEW_LENGTH)}...`;
      }
      list.push({ key, type, ttl, value });
    }

    return {
      code: 200,
      message: 'success',
      data: { list, total: keys.length, pageNum, pageSize },
    };
  }

  /**
   * 删除缓存 key(白名单校验,防误删)
   */
  async deleteCacheKey(key: string) {
    if (!CACHE_KEY_PREFIXES.some((p) => key.startsWith(p))) {
      throw new BadRequestException('仅允许删除已知业务缓存前缀的 key');
    }
    const deleted = await this.redis.del(key);
    return { code: 200, message: '删除成功', data: { deleted } };
  }

  /** SCAN 遍历匹配的 key(不使用 KEYS,防阻塞) */
  private async scanKeys(pattern: string): Promise<string[]> {
    const keys: string[] = [];
    let cursor = '0';
    do {
      const [next, batch] = await this.redis.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        100,
      );
      cursor = next;
      keys.push(...batch);
    } while (cursor !== '0');
    return keys;
  }

  /**
   * SCAN 遍历指定前缀的 key,并排除更长前缀的干扰
   *
   * glob `token_*` 会把 `token_info_x` 也匹配进来;业务 key 格式为"前缀+数字",
   * 因此要求去掉前缀后首字符是数字,保证 token_ 与 token_info_ 互不污染。
   */
  private async scanPrefixedKeys(prefix: string): Promise<string[]> {
    const all = await this.scanKeys(`${prefix}*`);
    return all.filter((key) => {
      const rest = key.slice(prefix.length);
      return rest.length > 0 && /^\d/.test(rest);
    });
  }

  /** SCAN 统计匹配 key 数量 */
  private async scanCount(pattern: string): Promise<number> {
    return (await this.scanKeys(pattern)).length;
  }

  /**
   * 采集服务器状态
   */
  async getServerInfo(): Promise<ServerInfo> {
    const cpuUsage = await this.getCpuUsage();
    const memory = this.getMemoryInfo();
    const disk = this.getDiskInfo();
    const loadAvg = this.getLoadAvg();

    return {
      cpu: { usage: cpuUsage },
      memory,
      disk,
      loadAvg,
      platform: os.platform(),
      arch: os.arch(),
      hostname: os.hostname(),
      uptime: Math.floor(os.uptime()),
    };
  }

  /**
   * 采集应用信息
   */
  async getAppInfo(): Promise<AppInfo> {
    const pkg = this.readPackageJson();
    const dbVersion = await this.getDbVersion();
    const now = Date.now();
    const runtime = Number(((now - APP_START_TIME) / 1000).toFixed(3));

    return {
      name: pkg.name || 'nestjs-admin',
      version: pkg.version || '0.0.0',
      nodeVersion: process.version,
      env: process.env.NODE_ENV || 'development',
      port: process.env.PORT || '3000',
      dbType: 'PostgreSQL',
      dbVersion,
      startTime: new Date(APP_START_TIME).toISOString(),
      runtime,
      runtimeText: formatDuration(runtime),
    };
  }

  /**
   * 计算 CPU 使用率（两次采样差值）
   */
  private async getCpuUsage(): Promise<number> {
    const sample1 = this.getCpuTimes();
    await new Promise((r) => setTimeout(r, 100));
    const sample2 = this.getCpuTimes();

    const idleDiff = sample2.idle - sample1.idle;
    const totalDiff = sample2.total - sample1.total;
    if (totalDiff <= 0) return 0;
    return Math.min(
      100,
      Math.max(0, Number(((1 - idleDiff / totalDiff) * 100).toFixed(1))),
    );
  }

  /**
   * 汇总所有 CPU 核的 idle/total 时间
   */
  private getCpuTimes(): { idle: number; total: number } {
    const cpus = os.cpus();
    let idle = 0;
    let total = 0;
    for (const cpu of cpus) {
      for (const type in cpu.times) {
        total += cpu.times[type as keyof typeof cpu.times];
      }
      idle += cpu.times.idle;
    }
    return { idle, total };
  }

  /**
   * 内存信息
   */
  private getMemoryInfo(): { total: number; used: number; usage: number } {
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    return {
      total: toGB(total),
      used: toGB(used),
      usage: Number(((used / total) * 100).toFixed(1)),
    };
  }

  /**
   * 磁盘信息（statfsSync 跨平台）
   */
  private getDiskInfo(): { total: number; used: number; usage: number } {
    try {
      const stat = fs.statfsSync(process.cwd());
      const total = stat.bsize * stat.blocks;
      const free = stat.bsize * stat.bavail;
      const used = total - free;
      return {
        total: toGB(total),
        used: toGB(used),
        usage: Number(((used / total) * 100).toFixed(1)),
      };
    } catch {
      return { total: 0, used: 0, usage: 0 };
    }
  }

  /**
   * 系统负载（Windows 上 Node 返回 [0,0,0]）
   */
  private getLoadAvg() {
    try {
      return os.loadavg().map((v) => Number(v.toFixed(2)));
    } catch {
      return [0, 0, 0];
    }
  }

  /**
   * 读取 package.json
   */
  private readPackageJson(): { name?: string; version?: string } {
    try {
      const pkgPath = path.resolve(process.cwd(), 'package.json');
      return JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as {
        name?: string;
        version?: string;
      };
    } catch {
      return {};
    }
  }

  /**
   * 查询数据库版本（失败回退为空字符串）
   */
  private async getDbVersion(): Promise<string> {
    try {
      const result = await this.prisma.$queryRaw<{ version: string }[]>`
        SELECT version()
      `;
      const row = Array.isArray(result) ? result[0] : result;
      return row?.version || '';
    } catch {
      return '';
    }
  }
}
