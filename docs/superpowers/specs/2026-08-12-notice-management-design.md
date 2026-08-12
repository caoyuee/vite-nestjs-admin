# 通知公告模块设计

- 日期:2026-08-12
- 状态:已确认
- 范围:后端 Notice 模块 + 管理端页面 + 首页用户查看入口 + 菜单

## 背景与目标

系统缺少公告/通知能力。管理员需要发布公告,登录用户在首页可查看。本次新增通知公告模块,复用岗位管理模块的同构模式,内容支持富文本。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 核心用途 | 管理员发布 + 登录用户在首页查看 |
| 用户端入口 | 首页(欢迎图下方"通知公告"卡片区,点击打开详情) |
| 内容形式 | 富文本正文(使用项目已有 wangEditor) |
| 状态流程 | 草稿 / 已发布 / 已下线 + 置顶 |
| 字段集 | 标题、内容(富文本)、类型(公告/通知)、置顶、状态、发布人、发布时间、浏览数 |
| 用户端可见范围 | 仅"已发布",置顶优先排序 |

## 数据库设计

`prisma/schema.prisma` 新增模型:

```prisma
model Notice {
  id            Int       @id @default(autoincrement())
  title         String    @db.VarChar(200)
  content       String    @db.Text
  type          String    @default("notice") @db.VarChar(20)
  isTop         Boolean   @default(false)
  status        Int       @default(0)
  publisherName String    @db.VarChar(100)
  publisherId   Int?
  publishTime   DateTime? @db.DateTime(6)
  viewCount     Int       @default(0)
  createTime    DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime    DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime    DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("notice")
}
```

字段说明:
- `status`:`0`=草稿 `1`=已发布 `2`=已下线
- `type`:`notice`=公告 `info`=通知
- `content` 存储富文本 HTML

## 后端设计

模块 `src/modules/notice/`,复用岗位模块模式。

### DTO

- `create-notice.dto.ts`:`title`(必填)、`content`(必填)、`type`(可选,默认 notice)、`isTop`(可选,默认 false)、`status`(可选,默认 0)
- `update-notice.dto.ts`:`PartialType(CreateNoticeDto)`
- `notice-list-query.dto.ts`(管理端):`pageNum`/`pageSize` + `title`/`type`/`status` 筛选
- `public-notice-query.dto.ts`(用户端):`pageNum`/`pageSize`(强制 status=1)

### Controller

管理端 `/api/system/notices`(`@UseGuards(JwtAuthGuard)`):
- `GET /` 列表分页
- `GET /:id` 详情(管理端可见任意状态)
- `POST /` 创建
- `PUT /:id` 编辑
- `DELETE /:id` 删除(软删除)
- `PUT /:id/status` 切换状态(body `{ status: 0|1|2 }`;置为已发布时自动写入发布人姓名/ID 与发布时间)
- `PUT /:id/top` 切换置顶(body `{ isTop: boolean }`)

写操作加 `@OperationLog('通知公告')`。

用户端 `/api/system/notices/public`:
- `GET /` 列表(仅 `status=1` 且 `deleteTime: null`,置顶优先 `isTop desc`、发布时间 `publishTime desc`)
- `GET /:id` 详情(仅已发布;浏览数 +1)

### Service

- `getNoticeList`(管理端分页筛选)、`getPublicNotices`(用户端已发布列表)、`getNoticeDetail`(管理端任意状态)
- `getPublicNoticeDetail`(仅已发布,`viewCount` 自增)
- `createNotice`(草稿默认;若 status=1 直接发布则写发布人/时间)
- `updateNotice`(编辑;编辑为已发布时补发布人/时间)
- `updateStatus`(切换状态,发布时写发布人/时间)
- `updateTop`(置顶切换)
- `deleteNotice`(软删除)

### 模块注册

`notice.module.ts` 注册 controller/service;`app.module.ts` imports 追加 `NoticeModule`。

## 前端设计

### API 与类型

`api/interface` 新增 `Notice` 命名空间:
- `BaseNotice`:title/content/type/isTop/status
- `QueryNotice`:pageNum/pageSize + title/type/status
- `CreateNotice`、`UpdateNotice`(含 id)、`NoticeItem`(含 id/publisherName/publisherId/publishTime/viewCount/createTime/updateTime)

`api/modules/system.ts` 新增:
- 管理端:`getNoticeList`、`addNotice`、`editNotice`、`delNotice`、`changeNoticeStatus`、`changeNoticeTop`
- 用户端:`getPublicNotices`、`getPublicNoticeDetail`

### 管理端页面 `views/system/noticeManage/`

- `index.vue`:ProTable 列表
  - 列:标题、类型(el-tag)、置顶(el-tag/标记)、状态(el-tag:草稿/已发布/已下线)、发布人、发布时间、浏览数、创建时间 + 操作
  - 操作:查看(ReadDialog 富文本只读)、编辑、删除;已发布行"下线"、非已发布行"发布";置顶 el-switch
  - 搜索:标题(input)、类型(select)、状态(select)
  - 新增按钮 → NoticeDrawer
- `components/NoticeDrawer.vue`:新增/编辑表单
  - 标题 input(必填)、类型 select(公告/通知)、内容 wangEditor(必填)、置顶 switch
  - 保存直接提交(新公告默认草稿)
- `components/NoticeDetailDialog.vue`:查看公告详情(富文本只读展示)

### 首页 `views/home/index.vue` 改造

- 保留欢迎图,下方新增"通知公告"卡片区
- 调 `getPublicNotices({ pageNum:1, pageSize:5 })` 展示前 5 条已发布公告
- 每条:标题 + 类型 tag + 发布时间 + 置顶标记;点击打开详情 dialog
- 详情 dialog 调 `getPublicNoticeDetail(id)` 展示富文本正文

### 菜单

- 系统管理(60)下插入菜单:`path /system/noticeManage`、name `noticeManage`、nameZH `通知公告`、component `/system/noticeManage/index`、type 1
- admin 角色 `useMenus` 追加新菜单 id

## 验证计划

- 后端:`pnpm check`、`pnpm build`;`pnpm prisma:push`、`pnpm prisma:generate`
- 前端:`pnpm check`、`pnpm build`
- 接口冒烟:
  1. 创建草稿公告 → 列表可见(status 0)
  2. 发布公告(状态置 1)→ 发布人/发布时间自动写入;用户端列表可见且置顶优先
  3. 下线(状态置 2)→ 用户端不可见
  4. 用户端详情浏览数 +1
  5. 软删除后各接口不可见
- 人工联调:前端菜单出现"通知公告"、管理端 CRUD 与富文本编辑、首页公告卡片与详情、置顶排序

## 边界与不做的事

- 不做强运营(强制弹窗/已读标记/横幅/推送)
- 不做按角色/部门的公告定向分发
- 不做公告附件/封面图
- 不做评论/点赞
- 用户端仅首页卡片入口,不做独立菜单页面
