# 系统参数配置模块设计

- 日期:2026-08-13
- 状态:已确认
- 范围:后端 Config 模块(CRUD + 读取服务)+ 前端参数设置页面 + 菜单

## 背景与目标

系统缺少集中式参数配置能力。管理员需要维护系统级键值配置(如系统名称、Logo、功能开关),业务代码可按 key 读取。本次新增系统参数配置模块,复用岗位/通知公告模块的同构模式。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 核心用途 | 系统级键值配置管理(CRUD),业务代码可按 key 读取 |
| 读取机制 | 管理端 CRUD + Service 层 `getValue(key)` 供业务读取(不暴露公开 HTTP 读取接口,按需再加) |
| 字段集 | 配置名、配置键(唯一)、配置值、类型(string/number/boolean/json)、是否内置、状态、备注 |
| 内置保护 | 内置项不可删除(可编辑),防误删系统关键参数 |
| 前端展示 | 系统管理下"参数设置"列表页(与岗位/字典页面同构) |

## 数据库设计

`prisma/schema.prisma` 新增模型:

```prisma
model Config {
  id          Int       @id @default(autoincrement())
  name        String    @db.VarChar(100)
  configKey   String    @unique @db.VarChar(100)
  configValue String    @db.Text
  configType  String    @default("string") @db.VarChar(20)
  isBuiltin   Boolean   @default(false)
  status      Int       @default(1)
  remark      String?   @db.VarChar(500)
  createTime  DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime  DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime  DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("config")
}
```

字段说明:
- `configKey`:配置键,唯一索引,用于代码读取
- `configType`:`string`(默认)/ `number` / `boolean` / `json`,创建/编辑时校验 `configValue` 合法性
- `isBuiltin`:内置标记,`true` 时禁止删除
- `status`:`0`=禁用 `1`=启用

## 后端设计

模块 `src/modules/config/`,复用岗位/通知公告模块模式。

### DTO

- `create-config.dto.ts`:`name`(必填)、`configKey`(必填)、`configValue`(必填)、`configType`(可选,默认 string)、`isBuiltin`(可选,默认 false)、`status`(可选,默认 1)、`remark`(可选)
- `update-config.dto.ts`:手动声明全可选字段,无默认值(避免 PartialType 默认值泄漏,参考通知公告 UpdateNoticeDto 的修复)
- `config-list-query.dto.ts`:`pageNum`/`pageSize` + `name`/`configKey`/`configType`/`status` 筛选

### Controller(管理端 `/api/system/configs`)

- `GET /` 列表分页
- `GET /:id` 详情
- `POST /` 创建
- `PUT /:id` 编辑
- `DELETE /:id` 删除(内置项返回 400)

写操作加 `@OperationLog('系统参数')`。统一响应 `{code, message, data}`,分页 `{list, total, pageNum, pageSize}`。

### Service

- `getConfigList`:分页 + name/configKey 模糊、configType/status 精确筛选,`deleteTime: null` 过滤,`orderBy: [{createTime:'desc'}]`
- `getConfigDetail`、`createConfig`(configKey 唯一校验)、`updateConfig`(configKey 唯一校验排除自身;内置项允许编辑但不允许修改 `configKey` 与 `isBuiltin`)
- `deleteConfig`:软删除(`updateMany` 置 `deleteTime`);`isBuiltin` 为 true 时抛 `BadRequestException('内置参数不可删除')`
- `getValue(configKey)`:供业务代码读取,返回启用状态(deleteTime null + status=1)下按 `configType` 解析的值(string/number/boolean/object|null)

### 类型校验

`configValue` 按 `configType` 校验:
- `number`:`Number(value)` 不为 NaN
- `boolean`:`'true'/'false'/'1'/'0'`
- `json`:可被 `JSON.parse`
- `string`:任意字符串(默认)

### 模块注册

`config.module.ts` 注册 controller/service(export ConfigService 供其他模块读取);`app.module.ts` imports 追加 `ConfigModule`。

## 前端设计

### API 与类型

`api/interface` 新增 `Config` 命名空间:
- `BaseConfig`:name/configKey/configValue/configType/isBuiltin/status/remark
- `QueryConfig`:pageNum/pageSize + name/configKey/configType/status
- `CreateConfig`、`UpdateConfig`(含 id)、`ConfigItem`(含 id/createTime/updateTime)

`api/modules/system.ts` 新增:`getConfigList`、`addConfig`、`editConfig`、`delConfig`(前缀 `/configs`)。

### 管理端页面 `views/system/configManage/`

- `index.vue`:ProTable 列表
  - 列:配置名、配置键、配置值、类型、内置(el-tag:内置/自定义)、状态(el-tag:启用/禁用)、备注、创建时间 + 操作(编辑/删除)
  - 搜索:配置名(input)、配置键(input)、类型(select:string/number/boolean/json)、状态(select:启用/禁用)
  - 内置项删除按钮禁用/隐藏(提示"内置参数不可删除")
  - 新增按钮 → ConfigDrawer
- `components/ConfigDrawer.vue`:新增/编辑表单
  - 配置名 input(必填)、配置键 input(必填)、配置值 input(必填)、类型 select(字符串/数字/布尔/JSON)、内置 switch、状态 switch、备注 textarea
  - 类型联动校验(number 校验数字、boolean 校验 true/false、json 校验 JSON.parse)
  - 编辑内置项时:配置键与内置标记只读

### 菜单

- 系统管理(60)下插入菜单:`path /system/configManage`、name `configManage`、nameZH `参数设置`、component `/system/configManage/index`、type 1
- admin 角色 `useMenus` 追加新菜单 id

## 验证计划

- 后端:`pnpm check`、`pnpm build`、`pnpm prisma:push`、`pnpm prisma:generate`、`pnpm test`(Jest 已修复,spec 可运行)
- 前端:`pnpm check`、`pnpm build`
- 单元测试(PostService/NoticeService 模式,mock PrismaService):
  - configKey 唯一冲突报错
  - 内置项删除拒绝
  - 内置项编辑不允许改 configKey/isBuiltin
  - getValue 按类型解析(string/number/boolean/json)
  - getValue 对禁用/删除项返回 null
- 接口冒烟:
  1. 创建配置项(各类型)→ 列表可见
  2. configKey 重复 → 400
  3. 内置项删除 → 400;非内置项删除 → 成功
  4. 编辑内置项尝试改 configKey → 400 或忽略
  5. 类型校验:number 传非数字 → 400;json 传非法 JSON → 400
  6. 软删除后列表不可见
- 人工联调:前端菜单出现"参数设置"、CRUD 与类型联动校验、内置项删除禁用

## 边界与不做的事

- 不做公开 HTTP 读取接口(读取能力由 Service 层 `getValue(key)` 提供,按需再暴露)
- 不做配置分组/分类
- 不做配置变更历史/审计
- 不做环境区分(dev/prod 配置分离)
- 不做参数导入导出
