# 定时任务模块设计

- 日期:2026-08-13
- 状态:已确认
- 范围:集成 @nestjs/schedule,内置清理类定时任务 + 任务启停管理 + 执行日志

## 背景与目标

系统菜单存在 `timingTask`(定时任务)占位入口(菜单 id 66),无对应后端模块与前端页面,点击会 404。本次集成 `@nestjs/schedule`,提供内置清理类任务的启停管理与执行日志,补上占位页面。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 核心用途 | 内置任务管理:任务由代码注册,启停/状态管理 + 执行日志展示 |
| 内置任务类型 | 清理类:清理过期操作日志、清理过期登录日志、清理临时文件 |
| 任务与日志存储 | 数据库:任务注册表 `cron_task` + 执行日志表 `cron_log` |
| 执行日志保留 | 自动清理(保留最近 N 条),避免无限增长 |
| 前端 | 复用 timingTask 菜单(id 66),页面为"任务列表 + 执行日志"双区 |
| 依赖 | 确认安装 `@nestjs/schedule`(用户已确认) |

## 数据库设计

`prisma/schema.prisma` 新增两个模型:

```prisma
model CronTask {
  id          Int       @id @default(autoincrement())
  taskKey     String    @unique @db.VarChar(100)
  taskName    String    @db.VarChar(100)
  cron        String    @db.VarChar(100)
  status      Int       @default(1)
  description String?   @db.VarChar(500)
  createTime  DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime  DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime  DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("cron_task")
}

model CronLog {
  id         Int       @id @default(autoincrement())
  taskKey    String    @db.VarChar(100)
  taskName   String    @db.VarChar(100)
  startTime  DateTime  @db.DateTime(6)
  endTime    DateTime  @db.DateTime(6)
  duration   Int
  status     Int       @default(1)
  message    String?   @db.VarChar(500)
  createTime DateTime? @default(now()) @map("create_time") @db.DateTime(6)

  @@map("cron_log")
}
```

字段说明:
- `CronTask.taskKey`:任务键,唯一(如 `clean_operation_log`),代码按 key 识别内置任务
- `CronTask.status`:`0`=停用 `1`=启用(启停状态持久化)
- `CronLog.status`:`0`=失败 `1`=成功
- `CronLog.startTime`/`endTime`/`duration` 记录执行时间与耗时

## 后端设计

### 新增依赖

安装 `@nestjs/schedule`(已确认)。

### 内置任务

`task-cleaner.service.ts`,注册以下 Cron 任务(启动时注册,按 DB 状态启停):

| taskKey | 任务名 | Cron | 动作 |
| --- | --- | --- | --- |
| `clean_operation_log` | 清理过期操作日志 | `0 0 2 * * *`(每天 2 点) | 删除 `operation_log` 中创建时间早于保留期(如 30 天)的记录 |
| `clean_login_log` | 清理过期登录日志 | `0 0 3 * * *`(每天 3 点) | 删除 `login_log` 中创建时间早于保留期的记录 |
| `clean_temp_file` | 清理临时文件 | `0 0 4 * * *`(每天 4 点) | 清理上传临时目录中超过保留期(如 7 天)的未关联文件(说明:本项目上传文件直接落盘,临时目录为 `resource/upload` 下超过保留期的孤儿文件,若无明确孤儿判定则打印统计日志) |
| `clean_task_log` | 清理任务执行日志 | `0 0 5 * * *`(每天 5 点) | 清理 `cron_log` 中超过最近 1000 条的执行日志,避免日志无限增长 |

说明:每个任务执行前读取 `cron_task.status`,停用任务直接跳过(输出"任务已停用"日志);执行开始/结束写 `cron_log`。

### 模块 `src/modules/task/`

DTO:
- `task-list-query.dto.ts`:`pageNum`/`pageSize` + `taskName`/`taskKey`/`status` 筛选
- `task-log-query.dto.ts`:`pageNum`/`pageSize` + `taskKey`(可选)/`status`(可选)
- `toggle-task.dto.ts`:`status: 0 | 1`(必填)

Controller `/api/system/tasks`(`@UseGuards(JwtAuthGuard)`):
- `GET /` 任务列表分页
- `PUT /:id/status` 启停切换(`@OperationLog('定时任务')`)
- `GET /:id/logs` 执行日志分页
- `DELETE /:id/logs` 清空该任务日志(`@OperationLog('定时任务')`)

Service:
- `TaskService`:
  - `getTaskList`:分页 + 筛选(deleteTime:null)
  - `toggleTask(id, status)`:更新 DB 状态;启用时用 `SchedulerRegistry` 注册/恢复对应 cron job,停用时删除 cron job(需能按 taskKey 找到已注册的 job)
  - `getTaskLogs`(按 taskKey)、`clearTaskLogs`(deleteMany 按 taskKey)
  - `recordLog(data)`:写 CronLog(供 cleaner 调用)
- `TaskCleanerService`:
  - 内置任务 `@Cron` 实现,依赖 `TaskService.recordLog` 记录日志
  - 各任务执行前检查 `cron_task.status`,停用则跳过
  - 清理操作:操作日志/登录日志按 `createTime < now - N 天` 物理删除(`deleteMany`);临时文件按目录扫描

### 模块注册

- `task.module.ts` 注册 `TaskService`/`TaskCleanerService`
- `app.module.ts`:`ScheduleModule.forRoot()` 全局注册 + imports `TaskModule`
- 种子数据:初始化 `cron_task` 三条内置任务记录(启动时 ensure 存在,`taskKey` 唯一 upsert)

## 前端设计

### API 与类型

`api/interface` 新增 `Task` 命名空间:
- `CronTask`:taskKey/taskName/cron/status/description
- `TaskLog`:taskKey/taskName/startTime/endTime/duration/status/message
- `QueryTask`、`QueryTaskLog`、`ToggleTask`(含 id)

`api/modules/system.ts` 新增:
- `getTaskList`(GET `/tasks`)
- `toggleTask`(PUT `/tasks/:id/status` body `{status}`)
- `getTaskLogs`(GET `/tasks/:id/logs`)
- `clearTaskLogs`(DELETE `/tasks/:id/logs`)

### 管理端页面 `views/system/timingTask/index.vue`

双区布局:
- **任务列表区**(ProTable):列 taskName/taskKey/cron/status(el-switch 点击 `toggleTask`)/description
- **执行日志区**(ProTable):列 taskName/startTime/endTime/duration(ms)/status(el-tag 成功/失败)/message
  - 顶部"清空日志"按钮(`clearTaskLogs`)
  - 点击任务行 → 日志区按该任务 `taskKey` 筛选

### 菜单

- 复用现有 timingTask 菜单(id 66),component 指向 `/system/timingTask/index`(本页面),admin 角色 useMenus 已含 66,无需改动。

## 验证计划

- 后端:`pnpm check`、`pnpm build`、`pnpm prisma:push`、`pnpm prisma:generate`、`pnpm test`
- 前端:`pnpm check`、`pnpm build`
- 单元测试:
  - `TaskService.getTaskList` 分页筛选
  - `TaskService.toggleTask` 状态更新与停用逻辑
  - `TaskService.recordLog` 写日志
  - `TaskService.getTaskLogs`/`clearTaskLogs`
- 接口冒烟:
  1. `GET /api/system/tasks` 返回三条内置任务
  2. 停用一个任务(`PUT status=0`)→ 列表状态更新;该任务不再执行(观察日志无新记录)
  3. 启用恢复(`PUT status=1`)→ 恢复执行
  4. `GET /:id/logs` 返回执行日志;`DELETE /:id/logs` 清空
  5. 手动触发内置任务验证执行日志写入(可通过临时缩短 Cron 或提供测试端点)
- 人工联调:前端 timingTask 页面任务列表/启停 switch/日志区展示

## 边界与不做的事

- 不做运行期动态创建/编辑任务(任务由代码注册)
- 不做任务调度表达式运行期修改
- 不做分布式/集群执行锁(单实例)
- 不做任务执行失败告警/重试
- 临时文件清理:若无明确的孤儿文件判定,则退化为扫描统计并记录,不强制删除
- 执行日志不做分页外的聚合统计
