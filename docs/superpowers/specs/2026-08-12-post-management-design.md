# 岗位管理模块设计

- 日期:2026-08-12
- 状态:已确认
- 范围:后端 Post 模块 + User 关联 + 前端岗位管理页面与用户管理联动

## 背景与目标

后台系统缺少"岗位"维度。用户目前仅有部门(`departmentId`),无法表达"在哪个部门担任什么岗位"。本次新增岗位管理模块,并让用户关联一个岗位(一对一,`postId`),实现岗位维度的用户组织信息。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 岗位是否关联用户 | 关联:User 表新增 `postId` |
| 关联粒度 | 一对一(单岗位 `postId`,与 `departmentId` 风格一致) |
| 岗位是否挂部门 | 全局岗位,不挂部门 |
| 岗位字段 | 名称、编码(唯一)、排序、状态、备注 |

## 数据库设计

`prisma/schema.prisma`:

```prisma
model Post {
  id         Int       @id @default(autoincrement())
  name       String    @db.VarChar(100)
  code       String    @unique @db.VarChar(100)
  sort       Int       @default(0)
  status     Boolean   @default(true)
  remark     String?   @db.VarChar(500)
  createTime DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("post")
}
```

`User` 模型新增字段(与 `departmentId` 并列,不建 Prisma relation,保持一致):

```prisma
postId Int? @map("post_id")
```

## 后端设计

模块 `src/modules/post/`,完全复用部门模块模式。

### DTO

- `create-post.dto.ts`:`name`(必填)、`code`(必填)、`sort`(可选,默认 0)、`status`(可选,默认 true)、`remark`(可选)
- `update-post.dto.ts`:同字段全部可选
- `post-list-query.dto.ts`:`pageNum`/`pageSize` + `name`/`code`/`status` 筛选

### Controller(前缀 `/api/system/posts`)

- `GET /` 列表分页
- `GET /:id` 详情
- `POST /` 创建
- `PUT /:id` 编辑
- `DELETE /:id` 删除(软删除)

写操作(POST/PUT/DELETE)加 `@OperationLog('岗位管理')`。统一响应 `{code, message, data}`,分页 `{list, total, pageNum, pageSize}`。

### Service

- `getPostList`:分页 + name/code 模糊、status 精确筛选,`deleteTime: null` 过滤,`orderBy: [{sort:'asc'},{createTime:'desc'}]`
- `getPostDetail`、`createPost`(code 唯一校验)、`updatePost`(code 唯一校验,排除自身)
- `deletePost`:软删除(`updateMany` 置 `deleteTime`);删除前校验不存在未删除用户 `postId === id`,否则 `BadRequestException('该岗位下存在用户，不能删除')`

### 用户模块改动

- `create-user.dto.ts`/`update-user.dto.ts` 新增 `postId?: number`(`@IsOptional` + `@IsInt`)
- `user.service.ts`:
  - 创建/编辑写入 `postId`
  - 列表查询后按 `postId` 批量查岗位,映射 `postName`
  - 详情接口同样补 `postName`

### 模块注册

- `post.module.ts` 注册 controller/service
- `app.module.ts` imports 增加 `PostModule`

## 前端设计

### API 与类型

- `api/interface` 新增 `Post` 命名空间:
  - `BasePost`:name/code/sort/status/remark
  - `QueryPost`:pageNum/pageSize + name/code/status
  - `CreatePost`、`UpdatePost`(含 id)、`PostItem`(含 id/createTime/updateTime)
- `SystemUser.BaseUser` 加 `postId?: number`;`SystemUser.UserItem` 加 `postName?: string`
- `api/modules/system.ts` 新增:`getPostList`、`addPost`、`editPost`、`delPost`(前缀 `/posts`)

### 岗位管理页面 `views/system/postManage/index.vue`

参考 `dictManage`:
- ProTable 列:名称、编码、排序、状态、备注、创建时间 + 操作(编辑/删除)
- 新增/编辑:Drawer 表单(`components/PostDrawer.vue`),删除走 `useHandleData`
- 状态列用 el-tag 展示

### 菜单

- 插入菜单:path `/system/postManage`、name `postManage`、nameZH `岗位管理`、component `/system/postManage/index`、parentId 60、type 1
- admin 角色 `useMenus` 追加新菜单 id

### 用户管理联动

- `userManage/index.vue`:
  - 新增 `getPostOptions()`(调 `getPostList`),传入 UserDrawer
  - 新增"岗位"列:`render: scope => scope.row.postName || '未分配'`
- `userManage/components/UserDrawer.vue`:
  - 新增 `postOptions` prop(岗位选项数组)
  - 表单新增"岗位"`el-select`(clearable,不强制必填)
  - `createDefaultUser` 加 `postId`

## 验证计划

- 后端:`pnpm check`、`pnpm build`;`pnpm prisma:push`、`pnpm prisma:generate`
- 前端:`pnpm check`、`pnpm build`
- 接口冒烟:
  1. 岗位创建/列表/编辑/详情
  2. 岗位 code 唯一校验(重复 code 报错)
  3. 用户绑定岗位后删除岗位返回 400(引用校验)
  4. 解绑后删除岗位成功
  5. 用户列表返回 `postName`
- 人工联调:前端菜单出现"岗位管理"、用户表单岗位下拉、列表岗位列、岗位页面增删改查

## 边界与不做的事

- 不做岗位多选(用户仅一个岗位)
- 不做岗位挂部门
- 不做岗位与角色的关系
- 不加外键约束(与 departmentId 一致,由应用层校验引用)
