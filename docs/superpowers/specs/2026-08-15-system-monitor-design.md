# 系统监控模块设计

- 日期:2026-08-15
- 状态:已确认
- 范围:后端 MonitorService 采集服务器状态与应用信息 + 前端系统监控页 + 菜单

## 背景与目标

系统缺少服务器运行状态展示。本次新增系统监控:展示服务器基础运行状态(CPU/内存/磁盘/负载/系统信息)与应用信息(版本/Node/环境/端口/数据库/运行时长),不引入第三方依赖(用 Node 内置 `os` 模块 + `fs.statfsSync`)。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 核心用途 | 服务器状态 + 应用信息 |
| 数据采集 | 实时快照 + 手动刷新(不存储历史) |
| 前端展示 | 卡片 + 进度条 + 信息表(复用 el-progress/el-descriptions) |
| 应用信息 | 应用名/版本/Node 版本/数据库/环境/端口/启动时间/运行时长 |
| 菜单位置 | 系统管理下"系统监控" |
| 依赖 | 无新增(用 Node 内置 os/fs/process) |

## 后端设计

### MonitorService(`src/modules/monitor/monitor.service.ts`)

**`getServerInfo()`** — 返回服务器状态:
- **CPU**:两次 `os.cpus()` 采样(间隔约 100ms)计算使用率(idle/total 差值);返回 `usage`(百分比)
- **内存**:`os.totalmem()` / `os.freemem()` → `total`(GB)/`used`(GB)/`usage`(百分比)
- **磁盘**:`fs.statfsSync(process.cwd())` → `total`/`free`/`usage`(百分比);块大小 = `bsize` × `blocks` / `bavail`
- **负载**:`os.loadavg()` → 1/5/15 分钟
- **系统**:`os.platform()`、`os.arch()`、`os.hostname()`、`os.uptime()`(秒→可读时长)

**`getAppInfo()`** — 返回应用信息:
- **应用名/版本**:读 `backend_nestjs/package.json`
- **Node 版本**:`process.version`
- **运行环境**:`process.env.NODE_ENV`
- **端口**:`process.env.PORT || 3000`
- **数据库**:类型(env 读取,如 PostgreSQL)+ 版本(通过 Prisma `$queryRaw('SELECT version()')` 获取,失败则显示 env 中类型)
- **启动时间/运行时长**:进程启动时间(`process.uptime()` 反推启动时刻或记录模块加载时间)+ 运行时长

### Controller `/api/system/monitor`

`@UseGuards(JwtAuthGuard)` + `@ApiBearerAuth()`:
- `GET /server` → getServerInfo
- `GET /app` → getAppInfo

统一返回 `{code, message, data}`。

### 模块注册

`monitor.module.ts` 注册 controller/service;`app.module.ts` imports 追加 `MonitorModule`。

## 前端设计

### API 与类型

`api/interface` 新增 `Monitor` 命名空间:
- `ServerInfo`:cpu(`{ usage }`)、memory(`{ total, used, usage }`)、disk(`{ total, used, usage }`)、loadAvg(`number[]`)、platform、arch、hostname、uptime(秒)
- `AppInfo`:name、version、nodeVersion、env、port、dbType、dbVersion、startTime、runtime

`api/modules/system.ts` 新增:
- `getServerInfo()`(GET `/monitor/server`)
- `getAppInfo()`(GET `/monitor/app`)

### 系统监控页 `views/system/monitor/index.vue`

- 顶部:标题 + "刷新"按钮 + 最近刷新时间
- **服务器状态区**(多个卡片 + 进度条):
  - CPU 使用率(el-progress,percentage 显示)
  - 内存:已用/总量 + 使用率(el-progress)
  - 磁盘:已用/总量 + 使用率(el-progress)
  - 系统负载:1/5/15 分钟三个值(仅展示)
  - 系统信息:平台/架构/主机名/运行时长(el-descriptions)
- **应用信息区**(el-descriptions):应用名/版本、Node 版本、运行环境、端口、数据库类型/版本、启动时间、运行时长

### 菜单

- 系统管理(60)下新增 `/system/monitor`,nameZH=系统监控,component `/system/monitor/index`;admin 角色 useMenus 追加

## 验证计划

- 后端:`pnpm check`、`pnpm build`;Jest 单测(`MonitorService`:CPU/内存/磁盘/负载/应用信息字段完整,无抛错)
- 前端:`pnpm check`、`pnpm build`
- 接口冒烟:
  1. `GET /api/system/monitor/server` 返回 CPU/内存/磁盘/负载/系统字段
  2. `GET /api/system/monitor/app` 返回应用信息(版本/Node/环境/端口/数据库)
  3. 数值合理(usage 0-100、磁盘非空)
- 人工联调:前端系统监控页展示、刷新按钮、菜单入口

## 边界与不做的事

- 不做历史趋势图表(实时快照)
- 不做进程/端口占用详情列表
- 不做告警/阈值通知
- 不做第三方库增强指标(温度/网络流量/GPU 等)
- Windows 平台 `os.loadavg()` 返回 [0,0,0](Node 限制),前端展示即可
