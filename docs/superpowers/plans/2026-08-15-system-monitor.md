# 系统监控 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增系统监控:后端 MonitorService 用 Node 内置 `os`/`fs`/`process` 采集服务器状态与应用信息,前端提供系统监控页(卡片+进度条+信息表)。

**Architecture:** 后端新建 `src/modules/monitor/` 模块。`MonitorService.getServerInfo()` 采集 CPU(两次 `os.cpus()` 采样)/内存/磁盘(`fs.statfsSync`)/负载/系统信息;`getAppInfo()` 读 package.json/process/Prisma(DB 版本)。Controller `/api/system/monitor` 提供 `GET /server`、`GET /app`。前端新增监控页 + API + 菜单。

**Tech Stack:** NestJS 11 + Prisma 7(PostgreSQL)+ Node 内置 os/fs/process(无第三方依赖);Vue 3 + Element Plus(ProTable 不需要,用卡片/进度条/描述)。

## Global Constraints

- 统一使用 `pnpm`,禁止 `npm`/`yarn`。
- 后端验证:`cd backend_nestjs && pnpm check`(tsc 0 errors)、`pnpm build`;单元测试 `pnpm test -- <spec>`(Jest 可运行)。
- 前端验证:`cd fronted_vite && pnpm check`、`pnpm build`。
- 所有 JSON 接口统一返回 `{ code, message, data }`。
- Controller 只处理路由/参数/认证/Swagger;业务逻辑放 Service。
- `prisma/schema.prisma` 是唯一 schema 来源(本模块**无需改 schema**)。
- 提交信息 `<type>(<scope>): <subject>`,scope 用 `nestjs` / `frontend` / `docs`。
- 中文 JSDoc/注释说明业务语义。
- 无新增依赖(Node 内置模块 + 已有 Prisma)。
- 端口配置从 `process.env.PORT || 3000`;环境 `process.env.NODE_ENV || 'development'`;数据库类型从 env `DB_*` 判断(有 DB_HOST 且无特殊即 PostgreSQL,本项目固定 PostgreSQL)。

---

### Task 1: MonitorService(TDD,spec 真实运行)

**Files:**
- Create: `backend_nestjs/src/modules/monitor/monitor.service.spec.ts`
- Create: `backend_nestjs/src/modules/monitor/monitor.service.ts`

**Interfaces:**
- Consumes: Node 内置 `os`/`fs`/`path`/`process`、`PrismaService`(查 DB 版本)。
- Produces:
  - `getServerInfo()` → `{ cpu: { usage }, memory: { total, used, usage }, disk: { total, used, usage }, loadAvg: [number,number,number], platform, arch, hostname, uptime }`
  - `getAppInfo()` → `{ name, version, nodeVersion, env, port, dbType, dbVersion, startTime, runtime }`

- [ ] **Step 1: 创建 monitor.service.spec.ts**

```ts
import { PrismaService } from '../../common/services/prisma.service';
import { MonitorService } from './monitor.service';

describe('MonitorService', () => {
  let service: MonitorService;

  beforeEach(() => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ version: 'PostgreSQL 16.4' }]),
    };
    service = new MonitorService(prisma as unknown as PrismaService);
  });

  it('returns server info with valid ranges', async () => {
    const info = await service.getServerInfo();

    expect(info.cpu.usage).toBeGreaterThanOrEqual(0);
    expect(info.cpu.usage).toBeLessThanOrEqual(100);
    expect(info.memory.total).toBeGreaterThan(0);
    expect(info.memory.usage).toBeGreaterThanOrEqual(0);
    expect(info.memory.usage).toBeLessThanOrEqual(100);
    expect(info.disk.total).toBeGreaterThan(0);
    expect(info.disk.usage).toBeGreaterThanOrEqual(0);
    expect(info.disk.usage).toBeLessThanOrEqual(100);
    expect(Array.isArray(info.loadAvg)).toBe(true);
    expect(info.platform).toBeTruthy();
    expect(info.arch).toBeTruthy();
    expect(info.hostname).toBeTruthy();
    expect(info.uptime).toBeGreaterThan(0);
  });

  it('returns app info with fields', async () => {
    const info = await service.getAppInfo();

    expect(info.name).toBeTruthy();
    expect(info.version).toBeTruthy();
    expect(info.nodeVersion).toBeTruthy();
    expect(info.env).toBeTruthy();
    expect(info.port).toBeTruthy();
    expect(info.dbType).toBe('PostgreSQL');
    expect(info.dbVersion).toContain('PostgreSQL');
    expect(info.startTime).toBeTruthy();
    expect(info.runtime).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd backend_nestjs
pnpm test -- src/modules/monitor/monitor.service.spec.ts
```

预期:FAIL,`Cannot find module './monitor.service'`。

- [ ] **Step 3: 实现 monitor.service.ts**

```ts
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
  /** 进程启动时刻 */
  private readonly startTime = new Date();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * 采集服务器状态
   */
  async getServerInfo() {
    const [cpuUsage, memory, disk, loadAvg] = await Promise.all([
      this.getCpuUsage(),
      this.getMemoryInfo(),
      this.getDiskInfo(),
      this.getLoadAvg(),
    ]);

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
  async getAppInfo() {
    const pkg = this.readPackageJson();
    const dbVersion = await this.getDbVersion();
    const now = Date.now();
    const runtime = Math.floor((now - this.startTime.getTime()) / 1000);

    return {
      name: pkg.name || 'nestjs-admin',
      version: pkg.version || '0.0.0',
      nodeVersion: process.version,
      env: process.env.NODE_ENV || 'development',
      port: process.env.PORT || '3000',
      dbType: 'PostgreSQL',
      dbVersion,
      startTime: this.startTime.toISOString(),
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
    return Math.min(100, Math.max(0, Number(((1 - idleDiff / totalDiff) * 100).toFixed(1))));
  }

  /**
   * 汇总所有 CPU 核的 idle/total 时间
   */
  private getCpuTimes() {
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
  private getMemoryInfo() {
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
  private getDiskInfo() {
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
      return JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    } catch {
      return {};
    }
  }

  /**
   * 查询数据库版本（失败回退为空字符串）
   */
  private async getDbVersion(): Promise<string> {
    try {
      const result = await this.prisma.$queryRaw<{ version: string }[]>(
        'SELECT version()',
      );
      const row = Array.isArray(result) ? result[0] : result;
      return row?.version || '';
    } catch {
      return '';
    }
  }
}
```

注意:
- `$queryRaw` 在 Prisma 7 的返回类型:可能是数组或单行。用 `Array.isArray(result) ? result[0] : result` 兼容。
- `runtimeText` 额外提供人类可读时长(前端可直接用,也可自行格式化)。
- spec 的 `getAppInfo` 断言 `dbVersion` 含 'PostgreSQL'——mock 的 $queryRaw 返回 `[{ version: 'PostgreSQL 16.4' }]`。
- `$queryRaw` 的 SQL 参数形式:`SELECT version()` 是字面量,无需参数。

- [ ] **Step 4: 运行测试确认通过**

```bash
cd backend_nestjs
pnpm test -- src/modules/monitor/monitor.service.spec.ts
```

预期:PASS,2 个用例全过。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0(0 errors)。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/src/modules/monitor/monitor.service.ts backend_nestjs/src/modules/monitor/monitor.service.spec.ts
git commit -m "feat(nestjs): 系统监控服务与单元测试"
```

---

### Task 2: MonitorController、MonitorModule 与注册

**Files:**
- Create: `backend_nestjs/src/modules/monitor/monitor.controller.ts`
- Create: `backend_nestjs/src/modules/monitor/monitor.module.ts`
- Modify: `backend_nestjs/src/app.module.ts`

**Interfaces:**
- Consumes: Task 1 的 MonitorService 方法签名。
- Produces: 路由 `/api/system/monitor`(`GET /server`、`GET /app`);MonitorModule 注册进 AppModule。

- [ ] **Step 1: 创建 monitor.controller.ts**

```ts
/**
 * @file monitor.controller.ts
 * @description 系统监控控制器
 */

import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { MonitorService } from './monitor.service';

/**
 * 系统监控控制器
 */
@ApiTags('系统监控')
@Controller('api/system/monitor')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class MonitorController {
  constructor(private readonly monitorService: MonitorService) {}

  @Get('server')
  @ApiOperation({ summary: '获取服务器状态' })
  getServerInfo() {
    return this.monitorService.getServerInfo();
  }

  @Get('app')
  @ApiOperation({ summary: '获取应用信息' })
  getAppInfo() {
    return this.monitorService.getAppInfo();
  }
}
```

注意:controller 返回 service 的 `{code, message, data}` 对象,`ResponseInterceptor` 会直通(不二次包装),与项目惯例一致。

- [ ] **Step 2: 创建 monitor.module.ts**

```ts
/**
 * @file monitor.module.ts
 * @description 系统监控模块定义
 */
import { Module } from '@nestjs/common';
import { MonitorController } from './monitor.controller';
import { MonitorService } from './monitor.service';

@Module({
  controllers: [MonitorController],
  providers: [MonitorService],
})
export class MonitorModule {}
```

- [ ] **Step 3: 在 app.module.ts 注册 MonitorModule**

import 区(NoticeModule 附近):

```ts
import { MonitorModule } from './modules/monitor/monitor.module';
```

imports 数组内:

```ts
    MonitorModule, // 系统监控模块：服务器状态与应用信息
```

- [ ] **Step 4: 后端整体检查与构建**

```bash
cd backend_nestjs
pnpm check
pnpm build
```

预期:两者 exit 0。

- [ ] **Step 5: 运行全量测试确认无回归**

```bash
cd backend_nestjs
pnpm test
```

预期:exit 0,所有既有测试 + monitor spec 通过。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/src/modules/monitor backend_nestjs/src/app.module.ts
git commit -m "feat(nestjs): 系统监控控制器与模块注册"
```

---

### Task 3: 前端类型与 API 封装

**Files:**
- Modify: `fronted_vite/src/api/interface/index.ts`
- Modify: `fronted_vite/src/api/modules/system.ts`

**Interfaces:**
- Consumes: 后端 `/api/system/monitor`。
- Produces:
  - `Monitor` 命名空间:`ServerInfo`、`AppInfo`
  - API:`getServerInfo`、`getAppInfo`

- [ ] **Step 1: interface/index.ts 新增 Monitor 命名空间**

在 `Task` 命名空间之后、`DictType` 之前插入:

```ts
//系统监控模块
export namespace Monitor {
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
}
```

- [ ] **Step 2: system.ts 新增监控 API**

顶部 import 追加 `Monitor`:

```ts
import type { ResPage, Menu, SystemUser, Role, Auth, System, Department, Post, Notice, Config, DictType, DictData, Task, Monitor } from "@/api/interface/index";
```

(以实际文件当前 import 为准,追加 `Monitor`)

文件末尾追加:

```ts
//服务器状态
export const getServerInfo = () => {
  return http.get<Monitor.ServerInfo>(PORT1 + `/monitor/server`);
};
//应用信息
export const getAppInfo = () => {
  return http.get<Monitor.AppInfo>(PORT1 + `/monitor/app`);
};
```

- [ ] **Step 3: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0。

- [ ] **Step 4: Commit**

```bash
git add fronted_vite/src/api
git commit -m "feat(frontend): 新增系统监控 API 与类型"
```

---

### Task 4: 前端系统监控页

**Files:**
- Create: `fronted_vite/src/views/system/monitor/index.vue`

**Interfaces:**
- Consumes: Task 3 的 getServerInfo/getAppInfo、Monitor 类型。
- Produces: 页面组件 `monitor`,供菜单动态加载。

- [ ] **Step 1: 创建 index.vue**

```vue
<template>
  <div class="monitor-page">
    <!-- 顶部操作栏 -->
    <div class="monitor-header card">
      <div class="monitor-title">系统监控</div>
      <div class="monitor-actions">
        <span v-if="lastRefresh" class="refresh-time">上次刷新：{{ lastRefresh }}</span>
        <el-button type="primary" :icon="Refresh" :loading="loading" @click="loadAll">刷新</el-button>
      </div>
    </div>

    <!-- 服务器状态 -->
    <div class="monitor-section">
      <div class="section-title">服务器状态</div>
      <div class="metric-grid">
        <div class="metric-card card">
          <div class="metric-label">CPU 使用率</div>
          <el-progress type="dashboard" :percentage="serverInfo?.cpu.usage ?? 0" :color="getUsageColor" />
        </div>
        <div class="metric-card card">
          <div class="metric-label">内存使用率</div>
          <el-progress type="dashboard" :percentage="serverInfo?.memory.usage ?? 0" :color="getUsageColor" />
          <div class="metric-detail">{{ formatGB(serverInfo?.memory.used) }} / {{ formatGB(serverInfo?.memory.total) }} GB</div>
        </div>
        <div class="metric-card card">
          <div class="metric-label">磁盘使用率</div>
          <el-progress type="dashboard" :percentage="serverInfo?.disk.usage ?? 0" :color="getUsageColor" />
          <div class="metric-detail">{{ formatGB(serverInfo?.disk.used) }} / {{ formatGB(serverInfo?.disk.total) }} GB</div>
        </div>
      </div>

      <el-descriptions title="系统信息" :column="2" border class="info-block">
        <el-descriptions-item label="操作系统">{{ serverInfo?.platform }}</el-descriptions-item>
        <el-descriptions-item label="架构">{{ serverInfo?.arch }}</el-descriptions-item>
        <el-descriptions-item label="主机名">{{ serverInfo?.hostname }}</el-descriptions-item>
        <el-descriptions-item label="运行时长">{{ formatUptime(serverInfo?.uptime) }}</el-descriptions-item>
        <el-descriptions-item label="负载(1/5/15分钟)" :span="2">
          {{ (serverInfo?.loadAvg || []).join(' / ') }}
        </el-descriptions-item>
      </el-descriptions>
    </div>

    <!-- 应用信息 -->
    <div class="monitor-section">
      <div class="section-title">应用信息</div>
      <el-descriptions title="应用信息" :column="2" border class="info-block">
        <el-descriptions-item label="应用名称">{{ appInfo?.name }}</el-descriptions-item>
        <el-descriptions-item label="应用版本">{{ appInfo?.version }}</el-descriptions-item>
        <el-descriptions-item label="Node 版本">{{ appInfo?.nodeVersion }}</el-descriptions-item>
        <el-descriptions-item label="运行环境">{{ appInfo?.env }}</el-descriptions-item>
        <el-descriptions-item label="服务端口">{{ appInfo?.port }}</el-descriptions-item>
        <el-descriptions-item label="数据库">{{ appInfo?.dbType }} {{ appInfo?.dbVersion }}</el-descriptions-item>
        <el-descriptions-item label="启动时间">{{ appInfo?.startTime }}</el-descriptions-item>
        <el-descriptions-item label="运行时长">{{ appInfo?.runtimeText }}</el-descriptions-item>
      </el-descriptions>
    </div>
  </div>
</template>

<script setup lang="ts" name="monitor">
import { ref, onMounted } from "vue";
import { Refresh } from "@element-plus/icons-vue";
import { getServerInfo, getAppInfo } from '@/api/modules/system'
import type { Monitor } from "@/api/interface";

const serverInfo = ref<Monitor.ServerInfo | null>(null);
const appInfo = ref<Monitor.AppInfo | null>(null);
const loading = ref(false);
const lastRefresh = ref("");

const loadAll = async () => {
  loading.value = true;
  try {
    const [server, app] = await Promise.all([getServerInfo(), getAppInfo()]);
    serverInfo.value = server.data;
    appInfo.value = app.data;
    lastRefresh.value = new Date().toLocaleTimeString("zh-CN");
  } catch (error) {
    // 拦截器已提示错误
  } finally {
    loading.value = false;
  }
};

const getUsageColor = (percentage: number) => {
  if (percentage < 60) return "#67c23a";
  if (percentage < 85) return "#e6a23c";
  return "#f56c6c";
};

const formatGB = (val?: number) => (val ?? 0).toFixed(2);

const formatUptime = (seconds?: number) => {
  if (seconds == null) return "-";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return [d && `${d}天`, h && `${h}时`, m && `${m}分`, `${s}秒`].filter(Boolean).join(" ");
};

onMounted(loadAll);
</script>

<style scoped lang="scss">
.monitor-page {
  display: flex;
  flex-direction: column;
  gap: 16px;

  .monitor-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px;

    .monitor-title {
      font-size: 16px;
      font-weight: 600;
    }

    .monitor-actions {
      display: flex;
      align-items: center;
      gap: 12px;

      .refresh-time {
        font-size: 13px;
        color: var(--el-text-color-secondary);
      }
    }
  }

  .monitor-section {
    .section-title {
      font-size: 15px;
      font-weight: 600;
      margin-bottom: 12px;
    }

    .metric-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 16px;

      .metric-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        padding: 20px;

        .metric-label {
          font-size: 14px;
          color: var(--el-text-color-secondary);
        }

        .metric-detail {
          font-size: 13px;
          color: var(--el-text-color-secondary);
        }
      }
    }

    .info-block {
      padding: 16px;
    }
  }
}
</style>
```

- [ ] **Step 2: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0(0 errors)。

- [ ] **Step 3: Commit**

```bash
git add fronted_vite/src/views/system/monitor
git commit -m "feat(frontend): 新增系统监控页面"
```

---

### Task 5: 菜单数据

**Files:**
- Modify: 数据库 `menu`、`role` 表(DBX)

**Interfaces:**
- Consumes: 系统管理菜单(id 60)、admin 角色 id 1。
- Produces: 菜单 `/system/monitor`,admin useMenus 追加。

- [ ] **Step 1: 插入系统监控菜单**

```sql
INSERT INTO menu ("index", "parentId", type, path, name, "nameZH", component, meta, status, update_time) VALUES
(0, 60, 1, '/system/monitor', 'monitor', '系统监控', '/system/monitor/index', '{"icon": "Monitor", "title": "系统监控", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}'::jsonb, true, now());
```

注意:PG 列名大小写敏感(`"parentId"`/`"nameZH"` 需引号),`status` 是 boolean(用 `true`),时间用 `now()`(不是 `NOW(6)`)。

- [ ] **Step 2: 查询新菜单 id 并追加 admin 角色**

```sql
SELECT id FROM menu WHERE path = '/system/monitor' AND delete_time IS NULL;
```

将返回的 id 记为 `<id>`,执行:

```sql
UPDATE role SET "useMenus" = "useMenus" || ',<id>', update_time = now() WHERE id = 1;
```

- [ ] **Step 3: 验证菜单接口返回**

启动后端后,直签 admin token 请求 `GET /api/system/menus/current`,确认系统管理子项含 `/system/monitor`。

---

### Task 6: 端到端冒烟验证与清理

**Files:**
- 无(运行与数据操作)

**Interfaces:**
- Consumes: Task 1-5 全部产物。

- [ ] **Step 1: 前后端构建与测试**

```bash
cd backend_nestjs && pnpm check && pnpm build && pnpm test
cd fronted_vite && pnpm check && pnpm build
```

预期:均 exit 0。

- [ ] **Step 2: 启动后端(临时端口,避免干扰用户 3000)**

```bash
cd backend_nestjs
$env:PORT = "3001"
Start-Process node -ArgumentList "dist/main.js" -PassThru -WindowStyle Hidden
```

(若 3000 空闲也可直接用;若用户进程占用 3000,用 3001。)

- [ ] **Step 3: 监控冒烟(Node 脚本,直签 admin token)**

1. `GET /api/system/monitor/server` → 返回 cpu/memory/disk/loadAvg/platform/arch/hostname/uptime;
2. 数值合理:memory.usage 在 0-100、disk.total > 0;
3. `GET /api/system/monitor/app` → 返回 name/version/nodeVersion/env/port/dbType/dbVersion/startTime/runtime;
4. dbType = 'PostgreSQL',dbVersion 非空;
5. 无 token 请求 → 401(接口受保护)。

- [ ] **Step 4: 清理**

冒烟无写入操作(只读),无测试数据残留;确认菜单接口返回新菜单。

- [ ] **Step 5: 停止后端**

```bash
Stop-Process -Id <PID> -Force
```

- [ ] **Step 6: 最终 commit**

```bash
git add -A
git commit -m "feat: 系统监控模块联调完成"
```

如无额外变更可跳过。

---

## Self-Review 记录

**1. Spec coverage:**
- MonitorService(服务器+应用信息)→ Task 1 ✓
- Controller + Module 注册 → Task 2 ✓
- 前端类型/API → Task 3 ✓
- 系统监控页 → Task 4 ✓
- 菜单 → Task 5 ✓
- 冒烟 → Task 6 ✓
- 边界(不做趋势/进程/告警/第三方指标)→ 设计即按此 ✓

**2. Placeholder scan:** 无 TBD/TODO;每步骤含具体代码/命令。Task 5 的 `<id>` 是运行时查询动态值,步骤已说明来源。

**3. Type consistency:**
- `cpu.usage`/`memory.total|used|usage`/`disk.total|used|usage`/`loadAvg`/`platform`/`arch`/`hostname`/`uptime` 在 service 返回与前端 ServerInfo 一致 ✓
- `name`/`version`/`nodeVersion`/`env`/`port`/`dbType`/`dbVersion`/`startTime`/`runtime`/`runtimeText` 在 service 返回与前端 AppInfo 一致 ✓
- API 函数名 `getServerInfo`/`getAppInfo` 前后端一致 ✓
- Service 方法名 `getServerInfo`/`getAppInfo` 在 controller 调用处一致 ✓
- 路由 `/api/system/monitor/server`、`/app` 前后端一致 ✓
