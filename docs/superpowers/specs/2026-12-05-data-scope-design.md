# 数据权限(dataScope)设计

- 日期:2026-12-05
- 状态:已确认
- 范围:角色数据范围配置 + 用户/登录日志/操作日志/公告/文件五个列表的数据范围过滤

## 背景与目标

对齐若依框架的数据权限能力:当前所有拥有列表查看权限的用户看到的都是全量数据,无法按部门/本人限定数据可见范围。本次为角色增加"数据范围"配置,并在五个列表查询中按范围过滤数据。

第一期仅过滤列表查询,不约束详情/编辑/删除等写操作(与若依行为一致)。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 应用范围 | 用户管理 + 登录日志 + 操作日志 + 通知公告 + 文件管理,共 5 个列表 |
| 多角色合并 | 取并集:任一角色"全部"则全部可见,否则取所有角色部门范围并集(∪ 本人) |
| 超管豁免 | 用户 ID=1 或拥有 role 标识为 `admin` 的角色时跳过过滤(双保险防误配) |
| 写操作 | 第一期仅列表过滤,详情/编辑/删除不校验目标数据归属 |
| 实现方案 | DataScopeService 解析合并 + 各列表 Service 显式合并 where 片段(方案 A) |

## 数据范围枚举

与若依保持一致的 5 档:

| 值 | 含义 | 范围来源 |
| --- | --- | --- |
| 1 | 全部数据 | 无限制 |
| 2 | 自定义部门 | 角色上配置的部门集合(customDept) |
| 3 | 本部门 | 用户所在部门(departmentId) |
| 4 | 本部门及以下 | 用户所在部门 + 全部子孙部门 |
| 5 | 仅本人 | 用户自己的数据 |

## 数据库设计

`prisma/schema.prisma` 的 `Role` 模型新增两个字段:

```prisma
model Role {
  // ...既有字段不变
  dataScope  Int    @default(1) @map("data_scope")
  customDept String @default("") @map("custom_dept") @db.Text
}
```

字段说明:

- `Role.dataScope`:数据范围,取值 1-5,默认 `1`(全部),存量角色升级后行为不变,无需数据迁移
- `Role.customDept`:`dataScope=2` 时生效,部门 ID 的 CSV 字符串;遵循项目 simple-array 约定,存取经 `parseCsvArray`/`toCsvArray` 双向转换,对外 API 返回 `number[]`

变更流程:`pnpm prisma:push` + `pnpm prisma:generate`,不维护 SQL 迁移文件。

## 核心服务:DataScopeService

位置:`backend_nestjs/src/common/services/data-scope.service.ts`,在 common 模块中注册并导出,业务模块按需注入。仅依赖 `PrismaService`。

### 范围解析 `resolveScope(user)`

输入:`{ id: number; roles: string /* CSV */; departmentId: number | null }`(取自 JWT sub 对应的用户记录)。

解析规则(按序短路):

1. `id === 1` 或任一角色 `role === 'admin'`(status=true 且未软删除)→ `{ kind: 'all' }`
2. 无有效角色 → `{ kind: 'filter', deptIds: [], selfOnly: true, userId }`(仅本人)
3. 逐有效角色(未软删除且 status=true,停用角色不参与合并)累计(任一角色 dataScope=1 直接返回 all):
   - `2`:customDept CSV 解析出的部门 ID(过滤已软删除部门)
   - `3`:user.departmentId(非空时)
   - `4`:user.departmentId 及其全部子孙(一次 findMany 全量未删除部门 + 内存递归建子树,避免 N+1)
   - `5`:selfOnly = true
4. 汇总:`deptIds` 去重后输出 `{ kind: 'filter', deptIds, selfOnly, userId }`

输出类型:

```ts
type DataScopeResult =
  | { kind: 'all' }
  | { kind: 'filter'; deptIds: number[]; selfOnly: boolean; userId: number };
```

语义:`kind=filter` 时可见数据 = 部门集合内的数据;`selfOnly=true` 时再并入本人数据。`selfOnly=true` 的条件:无角色、或任一角色为"仅本人"(dataScope=5)。

### where 片段 builder

| 方法 | 适用模型/字段 | 逻辑 |
| --- | --- | --- |
| `buildUserWhere(scope)` | User(`departmentId`/`id`) | all → `{}`;filter → OR 组合:deptIds 非空 → `{ departmentId: { in: deptIds } }`;selfOnly → `{ id: userId }`;两支都为空不可能出现(至少含本人) |
| `buildOwnerWhere(scope, userIdField)` | OperationLog.`userId`、Notice.`publisherId`、UploadFile.`uploaderId` | all → `{}`;filter → 先查范围内用户 ID 集合(departmentId in deptIds;selfOnly 为 true 时并入 id=userId 本人,均带 deleteTime: null),再 `{ [userIdField]: { in: ids } }`;ids 为空 → `{ [userIdField]: -1 }`(查不到任何数据) |
| `buildLoginLogWhere(scope)` | LoginLog(`username`) | 同上但映射为 username 集合 → `{ username: { in: usernames } }` |

已知限制(接受并在此注明):LoginLog 只存 username,用户改名后其历史日志无法与新 username 关联,数据范围过滤对改名前的历史日志存在匹配缺口。

## 接入点(4 个 Controller + 4 个 Service)

| 模块 | Controller 方法 | Service 方法 | 过滤字段 |
| --- | --- | --- | --- |
| user | `GET /api/system/users` 加 `@CurrentUser()` | `getUserList` 合并 `buildUserWhere` | departmentId |
| log | `GET /api/system/logs/login`、`GET /api/system/logs/operation` 加 `@CurrentUser()` | 对应列表方法合并 owner 片段 | userId / username |
| notice | `GET /api/system/notices` 加 `@CurrentUser()`(公开 `/public` 接口不动) | `getNoticeList` 合并 owner 片段 | publisherId |
| upload | `GET /api/upload/file` 加 `@CurrentUser()` | `getFileList` 合并 owner 片段 | uploaderId |

合并方式:`Object.assign(where, scopeFragment)`,不改变既有筛选逻辑与分页结构。

## 角色接口契约变化

- `CreateRoleDto`/`UpdateRoleDto` 新增:`dataScope?: number`(1-5,`@Min(1)@Max(5)` 校验)、`customDept?: number[]`
- 校验规则(Service 层):`dataScope=2` 时 `customDept` 必填非空,且每个部门 ID 必须存在且未被软删除,否则 400
- 角色列表/详情响应新增 `dataScope: number`、`customDept: number[]`(CSV 还原为数组)
- 前端 `src/api/interface/index.ts` 的 Role 接口同步补字段;前端 API 与后端 DTO 同步更新,不允许出现不一致契约

## 前端改动

- `RoleDrawer.vue`:新增"数据权限"下拉(全部数据/自定义部门/本部门/本部门及以下/仅本人);选择"自定义部门"时显示部门树多选(`el-tree-select`,数据源复用已有 `getDepartmentList`)
- `roleManage/index.vue`:列表新增"数据权限"列,tag 展示范围名称

## 错误处理与边界

- `dataScope=2` 且 customDept 为空/含不存在部门 → 400,前端表单校验先行拦截
- 用户无部门但角色为 3/4 → 该角色贡献空部门集合,可见范围由其他角色决定;全部为空则退化为仅本人
- 部门被软删除 → customDept 解析时过滤掉对应 ID,范围随之收窄
- 范围内用户 ID 集合查询始终带 `deleteTime: null`

## 测试方案

- 新建 `data-scope.service.spec.ts`(Jest,mock PrismaService):超管 ID=1 豁免、admin 角色豁免、并集合并、本部门及以下递归、无角色仅本人、customDept 含已删部门过滤
- `role.service.spec.ts` 补用例:dataScope=2 缺 customDept 报 400、dataScope 越界被 DTO 拦截
- `user.service.spec.ts` 补用例:scope=filter 时 where 合并正确
- 验证命令:前后端 `pnpm check` + `pnpm build`,后端 `pnpm test`
- 手工联调项(不依赖自动化):真实登录后以不同 dataScope 角色验证 5 个列表的过滤效果、el-tree-select 部门树交互
