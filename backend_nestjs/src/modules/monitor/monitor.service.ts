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

import { Injectable } from '@nestjs/common';
import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import { OnlineUserQueryDto } from './dto/online-user-query.dto';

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
