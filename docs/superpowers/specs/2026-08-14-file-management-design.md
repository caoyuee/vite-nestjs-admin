# 文件管理(切片上传 + 断点续传)设计

- 日期:2026-08-14
- 状态:已确认
- 范围:上传模块改造为切片上传(断点续传/秒传)+ UploadFile 元数据登记 + 文件管理页

## 背景与目标

当前上传模块仅将文件落盘到 `resource/upload/` 并返回路径,无元数据记录、无文件管理能力。本次改造:
1. 上传改为**切片上传**(2MB/片、3 并发),支持**断点续传**(续传已传分片)与**秒传**(md5 命中直接返回)
2. md5 计算用 **web-worker**,不阻塞主进程
3. 上传完成后登记 `UploadFile` 元数据,打通文件管理页(列表/预览/下载/删除)

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 核心用途 | 上传后登记元数据到数据库 + 文件列表管理 |
| 上传方式 | 切片上传(2MB/片、3 并发),web-worker 算 md5 不阻塞主进程 |
| 断点续传 | 临时目录存分片,续传时查询已传分片只传缺失的 |
| 秒传 | md5 唯一标识,文件已存在则直接返回 |
| 文件删除 | 软删元数据 + 物理删磁盘文件 |
| 筛选维度 | 类型(图片/文档/视频/其他)+ 名称 + 上传人 + 时间范围 |
| 预览能力 | 图片/视频页内预览,文档/通用下载 |
| 管理页上传 | 支持在文件管理页直接上传新文件 |
| 依赖 | 前端安装 `spark-md5`(web-worker 计算 md5,已确认) |

## 数据库设计

`prisma/schema.prisma` 新增模型:

```prisma
model UploadFile {
  id           Int       @id @default(autoincrement())
  md5          String    @db.VarChar(64)
  originalName String    @db.VarChar(255)
  filename     String    @db.VarChar(255)
  path         String    @db.VarChar(255)
  mimeType     String?   @db.VarChar(100)
  size         Int
  category     String    @default("other") @db.VarChar(20)
  uploaderId   Int?
  uploaderName String?   @db.VarChar(100)
  createTime   DateTime? @default(now()) @map("create_time") @db.Timestamp(6)
  updateTime   DateTime? @updatedAt @map("update_time") @db.Timestamp(6)
  deleteTime   DateTime? @map("delete_time") @db.Timestamp(6)

  @@index([md5])
  @@map("upload_file")
}
```

字段说明:
- `md5`:文件唯一标识(前端 web-worker 计算),用于秒传与断点续传
- `filename`:磁盘存储名(合并后命名,如 `时间戳+originalName`,沿用 upload.config 逻辑)
- `path`:相对路径 `resource/upload/{category}/{filename}`
- `category`:`image` / `document` / `video` / `other`(按 MIME 类型判定)
- `uploaderId`/`uploaderName`:上传人(JWT 获取,普通 Int 不建 relation)

## 后端设计

### 切片上传(`/api/upload`)

临时分片目录:`resource/upload/temp/{md5}/{chunkIndex}`。

端点:
- `POST /api/upload/chunk`:上传单个分片
  - 参数:`md5`(文件标识)、`chunkIndex`(分片序号,0 起)、`totalChunks`(总分片数)、`chunk`(file 字段,multipart)
  - 逻辑:校验 md5/chunkIndex/totalChunks,分片写入 `temp/{md5}/{chunkIndex}`;若已存在(续传重复)直接返回成功
- `GET /api/upload/chunk/status?md5=&totalChunks=`:断点续传查询
  - 返回:已传分片索引数组 `uploadedChunks`(缺失 = 0..totalChunks-1 中不在 uploadedChunks 的)
- `GET /api/upload/chunk/check?md5=`:秒传检查
  - 若 `upload_file` 存在 md5 记录(未删除)则返回 `{ exists: true, fileUrl: path }`,否则 `{ exists: false }`
- `POST /api/upload/chunk/merge`:合并
  - 参数:`md5`、`originalName`、`totalChunks`、`category`(可选,自动按 MIME 判定则传 `mimeType`)
  - 逻辑:
    1. 校验所有分片齐全
    2. 按 chunkIndex 顺序合并写入 `resource/upload/{category}/{filename}`(filename 沿用时间戳+处理名)
    3. 删除临时目录 `temp/{md5}`
    4. 登记 `upload_file` 元数据(含 uploader 信息,从 `@CurrentUser()` 取)
    5. 若该 md5 已存在(并发秒传),删除本次合并结果并返回已有记录
  - 返回:`{ fileUrl: path }`

### 文件管理(`/api/system/files`)

Controller `/api/system/files`(`@UseGuards(JwtAuthGuard)`):
- `GET /` 列表分页:`pageNum`/`pageSize` + `category`/`originalName`/`uploaderName`/`startTime`/`endTime` 筛选,`deleteTime: null`
- `DELETE /:id` 删除:软删元数据(`updateMany` 置 deleteTime)+ 物理删磁盘文件(`fs.unlink`,失败仅记录日志不阻断)
- 写操作加 `@OperationLog('文件管理')`

### Service

- `UploadFileService`:`getFileList`(分页筛选)、`deleteFile`(软删+物理删)、`registerFile`(合并后登记,供 chunk merge 调用)
- `ChunkUploadService`:`saveChunk`(写分片)、`getUploadedChunks`(查已传分片)、`checkExists`(秒传查重)、`mergeChunks`(合并+登记)

### 模块注册

`upload.module.ts` 注册 `UploadFileService`/`ChunkUploadService` 与新 controller;`app.module.ts` 的 `UploadModule` 保持注册。

## 前端设计

### 新增依赖

- `spark-md5`(web-worker 中计算文件 md5)
- web-worker 打包支持:优先用 Vite 原生 `new Worker(new URL(...), { type: 'module' })`;若不可行再考虑 `vite-plugin-worker`(实施时确认,新增依赖需说明)

### 上传工具 `src/utils/chunkUpload.ts`(或 `hooks/useChunkUpload.ts`)

- `computeFileMd5(file)`:web-worker 用 spark-md5 分块读取计算 md5,进度回调,不阻塞主线程
- `uploadFileInChunks(file, options)`:核心切片上传
  - 计算 md5 → `checkExists`(秒传)→ 命中直接返回
  - 否则 `getChunkStatus`(断点续传,得到已传分片)→ 切片(2MB)→ 3 并发上传缺失分片(带进度)→ `merge`
- 进度:已上传分片 / 总分片(百分比),供 UI 展示
- 支持取消(可选)

### API(`api/modules/upload.ts` 扩展)

- `uploadChunk(data)`(POST `/chunk`)
- `getChunkStatus(params)`(GET `/chunk/status`)
- `checkFileExists(params)`(GET `/chunk/check`)
- `mergeChunk(data)`(POST `/chunk/merge`)
- 文件管理:`getFileList`、`delFile`(前缀 `/files`,放 `system.ts`)

### 文件管理页 `views/system/fileManage/index.vue`

- ProTable 列表:
  - 列:缩略图/文件名、类型(category tag)、大小、上传人、上传时间、操作(预览/下载/删除)
  - 筛选:类型(select)、文件名(input)、上传人(input)、时间范围(date-picker)
  - 图片/视频页内预览(图片 el-image 大图,视频 video 标签)
  - 文档/通用:下载链接(`<a href>` 指向 `resource/upload/...` 或 `window.open`)
- 顶部"上传文件"按钮 → 上传对话框(文件选择 + 切片上传进度条 + 断点续传提示)

### 菜单

- 系统管理(60)下新增 `/system/fileManage`,nameZH=文件管理,component `/system/fileManage/index`;admin 角色 useMenus 追加

## 验证计划

- 后端:`pnpm check`、`pnpm build`、`pnpm prisma:push`、`pnpm prisma:generate`、`pnpm test`
- 前端:`pnpm check`、`pnpm build`
- 单元测试(`UploadFileService`/`ChunkUploadService`,mock PrismaService + fs):
  - 列表分页筛选
  - 删除(软删+物理删,物理删失败不阻断)
  - 分片保存/查询已传分片
  - 秒传检查(存在/不存在)
  - 合并(分片齐全/缺失校验、登记元数据)
- 接口冒烟:
  1. 上传一个文件的分片(切 2MB)→ `chunk/status` 返回已传分片
  2. 断点续传:上传部分分片后再次查询,缺失分片正确
  3. 全部上传后 `merge` → 返回 fileUrl,`upload_file` 有记录
  4. 秒传:同 md5 再次上传 → `checkExists` 返回 exists=true
  5. `GET /api/system/files` 列表含该文件
  6. `DELETE /api/system/files/:id` → 软删 + 磁盘文件删除,列表不再含
- 人工联调:前端文件管理页上传(进度条/断点续传)、预览、下载、删除、筛选

## 边界与不做的事

- 不做分片落库/Redis 记录(临时目录即可,重启丢失续传状态,可接受)
- 不做分片上传的并发限流/队列(3 并发固定)
- 不做文件预览转码(仅原格式预览/下载)
- 不做回收站(软删后物理删,不可恢复)
- 不做文件去重清理(秒传复用同 md5 记录)
- 上传文件大小上限沿用现有(图片 10MB、文档 50MB、视频 500MB、通用 100MB)
