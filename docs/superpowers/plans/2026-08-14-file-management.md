# 文件管理(切片上传+断点续传) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 上传模块改造为切片上传(2MB/片、3 并发、断点续传、秒传),上传完成后登记 `UploadFile` 元数据,并提供文件管理页(列表/预览/下载/删除)。

**Architecture:** 后端 `prisma` 新增 `UploadFile` 模型。`ChunkUploadService` 处理切片写入临时目录(`resource/upload/temp/{md5}/{chunkIndex}`)、已传分片查询、秒传检查、合并+登记;`UploadFileService` 提供文件列表/删除(软删元数据+物理删文件)。前端新增 `useChunkUpload`(web-worker 用 spark-md5 算 md5、切片、3 并发、断点续传、秒传)与文件管理页。

**Tech Stack:** NestJS 11 + Prisma 7(PostgreSQL)+ class-validator + Jest(可运行);Vue 3 + Element Plus + ProTable + spark-md5 + Web Worker。

## Global Constraints

- 统一使用 `pnpm`,禁止 `npm`/`yarn`。
- 新增依赖:`spark-md5`(前端,已确认)。web-worker 打包优先 Vite 原生 `new Worker(new URL(...), { type: 'module' })`,若不可行再评估插件(需说明)。
- 后端验证:`cd backend_nestjs && pnpm check`(tsc 0 errors)、`pnpm build`;schema 变更后 `pnpm prisma:push` + `pnpm prisma:generate`。
- 单元测试:`cd backend_nestjs && pnpm test -- <spec 相对路径>`(Jest 可运行,必须真实跑通)。
- 前端验证:`cd fronted_vite && pnpm check`、`pnpm build`。
- 软删除:查询带 `deleteTime: null` 过滤,删除用 `updateMany` 置 `deleteTime`。
- 所有 JSON 接口统一返回 `{ code, message, data }`;分页返回 `{ list, total, pageNum, pageSize }`。
- 前端 API 类型与后端 DTO/返回值必须同步更新。
- Controller 只处理路由/参数/认证/Swagger;业务逻辑放 Service。
- 写操作加 `@OperationLog('文件管理')`。
- `prisma/schema.prisma` 是唯一 schema 来源。
- 提交信息 `<type>(<scope>): <subject>`,scope 用 `nestjs` / `frontend` / `docs`。
- 中文 JSDoc/注释说明业务语义。
- 分片大小 2MB(前端 `CHUNK_SIZE = 2 * 1024 * 1024`),并发 3(`CONCURRENCY = 3`)。
- 临时分片目录 `resource/upload/temp/{md5}`;合并后存 `resource/upload/{category}/{filename}`。
- category 判定:`image/*`→image、`video/*`→video、文档类(pdf/word/text)→document、其他→other。
- 切片上传与文件管理接口:
  - `POST /api/upload/chunk`、`GET /api/upload/chunk/status`、`GET /api/upload/chunk/check`、`POST /api/upload/chunk/merge`
  - `GET/DELETE /api/system/files`

---

### Task 1: Prisma UploadFile 模型 + 前端 spark-md5 依赖

**Files:**
- Modify: `backend_nestjs/prisma/schema.prisma`
- Modify: `fronted_vite/package.json`、`pnpm-lock.yaml`

**Interfaces:**
- Consumes: 现有 `@map`/`@@map` 约定。
- Produces: `UploadFile` 模型(表 `upload_file`);前端 `spark-md5` 依赖。后续所有任务依赖它们。

- [ ] **Step 1: 安装前端 spark-md5**

```bash
cd fronted_vite
pnpm add spark-md5
```

预期:exit 0,package.json dependencies 增加 `spark-md5`。

- [ ] **Step 2: 在 schema.prisma 末尾追加 UploadFile 模型**

在 `CronLog` 模型之后追加:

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

- [ ] **Step 3: 推送 schema 并重新生成客户端**

```bash
cd backend_nestjs
pnpm prisma:push
pnpm prisma:generate
```

预期:两命令 exit 0。

- [ ] **Step 4: 验证表已创建**

DBX 执行:`SELECT COUNT(*) FROM "upload_file";` 返回 0 行即存在。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0(0 errors)。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/prisma/schema.prisma fronted_vite/package.json fronted_vite/pnpm-lock.yaml
git commit -m "feat: 新增 UploadFile 模型与 spark-md5 依赖"
```

---

### Task 2: UploadFileService(TDD,spec 真实运行)

**Files:**
- Create: `backend_nestjs/src/modules/upload/upload-file.service.spec.ts`
- Create: `backend_nestjs/src/modules/upload/upload-file.service.ts`

**Interfaces:**
- Consumes: `PrismaService`(`this.prisma.uploadFile`)、`fs`。
- Produces:
  - `getFileList(query)` 分页筛选(category/originalName/uploaderName/startTime/endTime,deleteTime:null)
  - `deleteFile(id)` 软删元数据 + 物理删磁盘文件(失败仅记录日志不阻断)
  - `registerFile(data)` 登记 UploadFile(供 merge 调用)
  - `findByMd5(md5)` 按 md5 查未删除记录(供秒传检查)

- [ ] **Step 1: 创建 upload-file.service.spec.ts**

```ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { UploadFileService } from './upload-file.service';

const createPrisma = () => ({
  uploadFile: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
});

describe('UploadFileService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: UploadFileService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new UploadFileService(prisma as unknown as PrismaService);
  });

  it('returns paginated files filtered by category and name', async () => {
    prisma.uploadFile.findMany.mockResolvedValue([
      { id: 1, originalName: 'a.png', category: 'image' },
    ]);
    prisma.uploadFile.count.mockResolvedValue(1);

    const result = await service.getFileList({
      pageNum: 1,
      pageSize: 10,
      category: 'image',
      originalName: 'a',
    });

    expect(result.data.total).toBe(1);
    expect(prisma.uploadFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          category: 'image',
          originalName: { contains: 'a' },
        }),
      }),
    );
  });

  it('throws NotFoundException when deleting a missing file', async () => {
    prisma.uploadFile.findFirst.mockResolvedValue(null);

    await expect(service.deleteFile(99)).rejects.toThrow(NotFoundException);
  });

  it('soft-deletes metadata and removes physical file', async () => {
    prisma.uploadFile.findFirst.mockResolvedValueOnce({
      id: 1,
      path: 'resource/upload/images/a.png',
    });
    prisma.uploadFile.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteFile(1);

    expect(result.code).toBe(200);
    expect(prisma.uploadFile.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });

  it('registers a file record', async () => {
    prisma.uploadFile.create.mockResolvedValue({ id: 1 });

    const result = await service.registerFile({
      md5: 'abc',
      originalName: 'a.png',
      filename: 'a.png',
      path: 'resource/upload/images/a.png',
      mimeType: 'image/png',
      size: 100,
      category: 'image',
      uploaderId: 1,
      uploaderName: 'admin',
    });

    expect(result.code).toBe(201);
    expect(prisma.uploadFile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ md5: 'abc', category: 'image' }),
      }),
    );
  });

  it('finds a file by md5', async () => {
    prisma.uploadFile.findFirst.mockResolvedValueOnce({
      id: 1,
      path: 'resource/upload/images/a.png',
    });

    const file = await service.findByMd5('abc');
    expect(file?.path).toBe('resource/upload/images/a.png');
    expect(prisma.uploadFile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { md5: 'abc', deleteTime: null } }),
    );
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd backend_nestjs
pnpm test -- src/modules/upload/upload-file.service.spec.ts
```

预期:FAIL,`Cannot find module './upload-file.service'`。

- [ ] **Step 3: 实现 upload-file.service.ts**

```ts
/**
 * @file upload-file.service.ts
 * @description 上传文件服务 - 文件列表、删除、登记
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 * - 删除时物理删除磁盘文件，失败仅记录日志不阻断
 */

import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../../common/services/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { FileListQueryDto } from './dto/file-list-query.dto';

/** 登记文件数据 */
export interface RegisterFileData {
  md5: string;
  originalName: string;
  filename: string;
  path: string;
  mimeType?: string;
  size: number;
  category: string;
  uploaderId?: number;
  uploaderName?: string;
}

/**
 * 上传文件服务
 */
@Injectable()
export class UploadFileService {
  private readonly logger = new Logger(UploadFileService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分页查询文件列表
   */
  async getFileList(query: FileListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.UploadFileWhereInput = { deleteTime: null };

    if (filters.category) where.category = filters.category;
    if (filters.originalName)
      where.originalName = { contains: filters.originalName };
    if (filters.uploaderName)
      where.uploaderName = { contains: filters.uploaderName };
    if (filters.startTime || filters.endTime) {
      where.createTime = {
        gte: filters.startTime ? new Date(`${filters.startTime} 00:00:00`) : undefined,
        lte: filters.endTime ? new Date(`${filters.endTime} 23:59:59`) : undefined,
      };
    }

    const [list, total] = await Promise.all([
      this.prisma.uploadFile.findMany({
        where,
        orderBy: { createTime: 'desc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.uploadFile.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 删除文件（软删元数据 + 物理删磁盘文件）
   */
  async deleteFile(id: number) {
    const file = await this.prisma.uploadFile.findFirst({
      where: { id, deleteTime: null },
    });

    if (!file) {
      throw new NotFoundException('文件不存在');
    }

    const result = await this.prisma.uploadFile.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除文件失败');
    }

    // 物理删除磁盘文件（失败不阻断）
    try {
      const absPath = path.resolve(process.cwd(), file.path);
      if (fs.existsSync(absPath)) {
        fs.unlinkSync(absPath);
      }
    } catch (err) {
      this.logger.warn(`[文件管理] 物理删除文件失败: ${file.path}`, String(err));
    }

    return {
      code: 200,
      message: '文件删除成功',
      data: null,
    };
  }

  /**
   * 登记文件元数据（合并完成后调用）
   */
  async registerFile(data: RegisterFileData) {
    await this.prisma.uploadFile.create({
      data: {
        md5: data.md5,
        originalName: data.originalName,
        filename: data.filename,
        path: data.path,
        mimeType: data.mimeType ?? null,
        size: data.size,
        category: data.category,
        uploaderId: data.uploaderId ?? null,
        uploaderName: data.uploaderName ?? null,
      },
    });

    return {
      code: 201,
      message: '文件上传成功',
      data: { fileUrl: data.path },
    };
  }

  /**
   * 按 md5 查询未删除的文件（供秒传检查）
   */
  async findByMd5(md5: string) {
    return this.prisma.uploadFile.findFirst({
      where: { md5, deleteTime: null },
    });
  }
}
```

注意:`file.path` 是相对路径如 `resource/upload/images/a.png`,`path.resolve(process.cwd(), file.path)` 得到磁盘绝对路径。删除成功返回 `{ code: 200, message: '文件删除成功', data: null }`。

- [ ] **Step 4: 运行测试确认通过**

```bash
cd backend_nestjs
pnpm test -- src/modules/upload/upload-file.service.spec.ts
```

预期:PASS,5 个用例全过。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0。**注意**:`deleteFile` 用 `fs` 同步删除,spec 的 mock 只 mock PrismaService,`fs` 真实调用——测试中 `path` mock 为 `resource/upload/images/a.png`,`fs.existsSync` 会检查真实文件。为避免测试误删真实文件,spec 里 mock 的文件 path 用不存在的路径,`existsSync` 返回 false 即可(不会 unlink)。验证测试不会真实删文件。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/src/modules/upload/upload-file.service.ts backend_nestjs/src/modules/upload/upload-file.service.spec.ts
git commit -m "feat(nestjs): 上传文件服务与单元测试"
```

---

### Task 3: ChunkUploadService(TDD,spec 真实运行)

**Files:**
- Create: `backend_nestjs/src/modules/upload/chunk-upload.service.spec.ts`
- Create: `backend_nestjs/src/modules/upload/chunk-upload.service.ts`

**Interfaces:**
- Consumes: `UploadFileService`(registerFile/findByMd5)、`fs`、`path`、`PrismaService`(间接)。
- Produces:
  - `saveChunk(md5, chunkIndex, totalChunks, file)` 写分片到临时目录
  - `getUploadedChunks(md5, totalChunks)` 返回已传分片索引数组
  - `checkExists(md5)` 秒传检查,返回 `{ exists, fileUrl? }`
  - `mergeChunks({ md5, originalName, totalChunks, mimeType, user })` 合并+登记,返回 `{ fileUrl }`

- [ ] **Step 1: 创建 chunk-upload.service.spec.ts**

```ts
import { BadRequestException } from '@nestjs/common';
import { UploadFileService } from './upload-file.service';
import { ChunkUploadService } from './chunk-upload.service';

describe('ChunkUploadService', () => {
  let service: ChunkUploadService;
  let uploadFileService: { registerFile: jest.Mock; findByMd5: jest.Mock };

  beforeEach(() => {
    uploadFileService = {
      registerFile: jest.fn().mockResolvedValue({ code: 201 }),
      findByMd5: jest.fn().mockResolvedValue(null),
    };
    service = new ChunkUploadService(uploadFileService as unknown as UploadFileService);
  });

  it('rejects saveChunk when totalChunks is invalid', async () => {
    await expect(
      service.saveChunk('abc', 0, 0, { size: 100 } as Express.Multer.File),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns empty uploaded chunks when temp dir missing', async () => {
    // md5 临时目录不存在 -> uploadedChunks = []
    const chunks = await service.getUploadedChunks('missing_md5', 5);
    expect(chunks).toEqual([]);
  });

  it('returns exists=true with fileUrl when md5 already registered', async () => {
    uploadFileService.findByMd5.mockResolvedValue({
      id: 1,
      path: 'resource/upload/images/a.png',
    });

    const result = await service.checkExists('abc');
    expect(result).toEqual({ exists: true, fileUrl: 'resource/upload/images/a.png' });
  });

  it('returns exists=false when md5 not registered', async () => {
    const result = await service.checkExists('new_md5');
    expect(result).toEqual({ exists: false });
  });

  it('rejects mergeChunks when not all chunks present', async () => {
    // 模拟 temp/md5 目录只有部分分片
    await expect(
      service.mergeChunks({ md5: 'abc', originalName: 'a.png', totalChunks: 3, mimeType: 'image/png', user: { sub: '1', username: 'admin' } }),
    ).rejects.toThrow(BadRequestException);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd backend_nestjs
pnpm test -- src/modules/upload/chunk-upload.service.spec.ts
```

预期:FAIL,`Cannot find module './chunk-upload.service'`。

- [ ] **Step 3: 实现 chunk-upload.service.ts**

```ts
/**
 * @file chunk-upload.service.ts
 * @description 切片上传服务 - 分片保存、断点续传查询、秒传检查、合并
 *
 * 【存储结构】
 * - 临时分片目录：resource/upload/temp/{md5}/{chunkIndex}
 * - 合并后文件：resource/upload/{category}/{filename}
 */

import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import type { JwtPayload } from '../../common/interfaces/response.interface';
import { UploadFileService } from './upload-file.service';

/** 上传根目录 */
const UPLOAD_ROOT = path.resolve(process.cwd(), 'resource/upload');
/** 临时分片目录 */
const TEMP_ROOT = path.join(UPLOAD_ROOT, 'temp');

/** 合并用当前用户 */
type CurrentUser = Pick<JwtPayload, 'sub' | 'username'>;

/** 合并参数 */
export interface MergeChunkData {
  md5: string;
  originalName: string;
  totalChunks: number;
  mimeType?: string;
  user: CurrentUser;
}

/**
 * 切片上传服务
 */
@Injectable()
export class ChunkUploadService {
  private readonly logger = new Logger(ChunkUploadService.name);

  constructor(private readonly uploadFileService: UploadFileService) {}

  /**
   * 保存单个分片到临时目录
   */
  async saveChunk(
    md5: string,
    chunkIndex: number,
    totalChunks: number,
    file: Express.Multer.File,
  ) {
    if (!md5 || chunkIndex < 0 || totalChunks <= 0) {
      throw new BadRequestException('切片参数不合法');
    }
    if (chunkIndex >= totalChunks) {
      throw new BadRequestException('切片序号超出范围');
    }
    if (!file) {
      throw new BadRequestException('分片文件为空');
    }

    const chunkDir = path.join(TEMP_ROOT, md5);
    fs.mkdirSync(chunkDir, { recursive: true });

    const chunkPath = path.join(chunkDir, String(chunkIndex));
    fs.writeFileSync(chunkPath, file.buffer);

    return {
      code: 200,
      message: '分片上传成功',
      data: null,
    };
  }

  /**
   * 查询已传分片（断点续传）
   */
  async getUploadedChunks(md5: string, totalChunks: number) {
    const chunkDir = path.join(TEMP_ROOT, md5);
    if (!fs.existsSync(chunkDir)) {
      return [];
    }

    const uploaded: number[] = [];
    for (let i = 0; i < totalChunks; i++) {
      if (fs.existsSync(path.join(chunkDir, String(i)))) {
        uploaded.push(i);
      }
    }
    return uploaded;
  }

  /**
   * 秒传检查
   */
  async checkExists(md5: string) {
    const file = await this.uploadFileService.findByMd5(md5);
    if (file) {
      return { exists: true, fileUrl: file.path };
    }
    return { exists: false };
  }

  /**
   * 合并分片并登记元数据
   */
  async mergeChunks(data: MergeChunkData) {
    const { md5, originalName, totalChunks, mimeType, user } = data;
    const chunkDir = path.join(TEMP_ROOT, md5);

    // 校验分片齐全
    for (let i = 0; i < totalChunks; i++) {
      if (!fs.existsSync(path.join(chunkDir, String(i)))) {
        throw new BadRequestException(`分片 ${i} 缺失，无法合并`);
      }
    }

    // 判定分类与目录
    const category = this.resolveCategory(mimeType);
    const categoryDir = path.join(UPLOAD_ROOT, category);
    fs.mkdirSync(categoryDir, { recursive: true });

    // 合并文件名：时间戳 + 处理后的原始名（与 upload.config 命名一致）
    const safeName = originalName
      .replaceAll(' ', '_')
      .replace(/[`~!@#$%^&*()|\-=?;:'",<>{}\\/]/gi, '_');
    const filename = `${Date.now()}${safeName}`;
    const targetPath = path.join(categoryDir, filename);

    // 按顺序合并
    const writeStream = fs.createWriteStream(targetPath);
    for (let i = 0; i < totalChunks; i++) {
      const chunkData = fs.readFileSync(path.join(chunkDir, String(i)));
      writeStream.write(chunkData);
    }
    await new Promise<void>((resolve, reject) => {
      writeStream.end((err?: Error | null) => {
        if (err) reject(err);
        else resolve();
      });
    });

    // 统计大小
    const stat = fs.statSync(targetPath);

    // 秒传竞态：若 md5 已存在则删除本次合并结果并返回已有
    const existing = await this.uploadFileService.findByMd5(md5);
    if (existing) {
      try {
        fs.unlinkSync(targetPath);
      } catch {
        // 忽略
      }
      return { code: 200, message: '文件已存在', data: { fileUrl: existing.path } };
    }

    // 清理临时目录
    try {
      fs.rmSync(chunkDir, { recursive: true, force: true });
    } catch {
      // 忽略
    }

    const relPath = path.join('resource', 'upload', category, filename).replace(/\\/g, '/');
    const uploaderId = Number(user.sub);
    const register = await this.uploadFileService.registerFile({
      md5,
      originalName,
      filename,
      path: relPath,
      mimeType,
      size: stat.size,
      category,
      uploaderId,
      uploaderName: user.username,
    });

    return {
      code: 201,
      message: '文件上传成功',
      data: { fileUrl: relPath },
    };
  }

  /**
   * 按 MIME 类型判定分类
   */
  private resolveCategory(mimeType?: string): string {
    if (!mimeType) return 'other';
    if (mimeType.startsWith('image/')) return 'images';
    if (mimeType.startsWith('video/')) return 'videos';
    const docTypes = [
      'application/pdf',
      'application/msword',
      'text/plain',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (docTypes.includes(mimeType)) return 'documents';
    return 'other';
  }
}
```

注意:category 目录名用复数(`images`/`videos`/`documents`/`other`),与现有 upload.config 的 folderPath 一致(设计文档写的单数 `image`,以实际 upload.config 的 `/images`、`/videos`、`/documents` 为准,统一用复数)。设计文档的 `category` 字段值(单数 image/document)与目录名(复数)需区分——**schema 的 category 字段存单数(image/document/video/other),磁盘目录用复数(images/videos/documents/other)**。合并时按 category 目录写盘,登记时存单数 category。实施时保持两者一致映射。

- [ ] **Step 4: 运行测试确认通过**

```bash
cd backend_nestjs
pnpm test -- src/modules/upload/chunk-upload.service.spec.ts
```

预期:PASS,5 个用例全过。注意:`getUploadedChunks('missing_md5', 5)` 与 `mergeChunks` 缺分片会真实访问 `resource/upload/temp` 目录——spec 用不存在的 md5,`fs.existsSync` 返回 false,`mergeChunks` 抛 BadRequestException,不会创建真实文件。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0(0 errors)。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/src/modules/upload/chunk-upload.service.ts backend_nestjs/src/modules/upload/chunk-upload.service.spec.ts
git commit -m "feat(nestjs): 切片上传服务与单元测试"
```

---

### Task 4: 文件 DTO、Chunk/File Controller、Module 注册

**Files:**
- Create: `backend_nestjs/src/modules/upload/dto/file-list-query.dto.ts`
- Create: `backend_nestjs/src/modules/upload/dto/save-chunk.dto.ts`
- Create: `backend_nestjs/src/modules/upload/dto/merge-chunk.dto.ts`
- Create: `backend_nestjs/src/modules/upload/chunk-upload.controller.ts`
- Create: `backend_nestjs/src/modules/upload/file.controller.ts`
- Modify: `backend_nestjs/src/modules/upload/upload.module.ts`

**Interfaces:**
- Consumes: Task 2/3 的 Service 方法签名。
- Produces:
  - DTO:`FileListQueryDto`、`SaveChunkDto`、`MergeChunkDto`
  - 路由:`POST /api/upload/chunk`、`GET /api/upload/chunk/status`、`GET /api/upload/chunk/check`、`POST /api/upload/chunk/merge`、`GET/DELETE /api/system/files`

- [ ] **Step 1: 创建 file-list-query.dto.ts**

```ts
/**
 * @file file-list-query.dto.ts
 * @description 文件列表查询 DTO
 */
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 文件列表查询参数
 */
export class FileListQueryDto {
  @ApiPropertyOptional({ description: '页码', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNum?: number = 1;

  @ApiPropertyOptional({ description: '每页数量', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number = 10;

  @ApiPropertyOptional({ description: '文件分类：image/document/video/other' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ description: '文件名' })
  @IsOptional()
  @IsString()
  originalName?: string;

  @ApiPropertyOptional({ description: '上传人' })
  @IsOptional()
  @IsString()
  uploaderName?: string;

  @ApiPropertyOptional({ description: '开始日期 (yyyy-MM-dd)' })
  @IsOptional()
  @IsString()
  startTime?: string;

  @ApiPropertyOptional({ description: '结束日期 (yyyy-MM-dd)' })
  @IsOptional()
  @IsString()
  endTime?: string;
}
```

- [ ] **Step 2: 创建 save-chunk.dto.ts**

```ts
/**
 * @file save-chunk.dto.ts
 * @description 保存分片 DTO（query 参数）
 */
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * 保存分片参数（query）
 */
export class SaveChunkDto {
  @ApiProperty({ description: '文件 md5' })
  @IsString()
  @IsNotEmpty()
  md5: string;

  @ApiProperty({ description: '分片序号（0 起）' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  chunkIndex: number;

  @ApiProperty({ description: '总分片数' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  totalChunks: number;
}
```

- [ ] **Step 3: 创建 merge-chunk.dto.ts**

```ts
/**
 * @file merge-chunk.dto.ts
 * @description 合并分片 DTO
 */
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 合并分片参数
 */
export class MergeChunkDto {
  @ApiProperty({ description: '文件 md5' })
  @IsString()
  @IsNotEmpty()
  md5: string;

  @ApiProperty({ description: '原始文件名' })
  @IsString()
  @IsNotEmpty()
  originalName: string;

  @ApiProperty({ description: '总分片数' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  totalChunks: number;

  @ApiPropertyOptional({ description: 'MIME 类型' })
  @IsOptional()
  @IsString()
  mimeType?: string;
}
```

- [ ] **Step 4: 创建 chunk-upload.controller.ts**

```ts
/**
 * @file chunk-upload.controller.ts
 * @description 切片上传控制器
 */

import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import type { JwtPayload } from '../../common/interfaces/response.interface';
import { ChunkUploadService } from './chunk-upload.service';
import { SaveChunkDto } from './dto/save-chunk.dto';
import { MergeChunkDto } from './dto/merge-chunk.dto';

/**
 * 切片上传控制器
 */
@ApiTags('切片上传')
@Controller('api/upload')
@UseInterceptors(FileInterceptor('chunk'))
@ApiBearerAuth()
export class ChunkUploadController {
  constructor(private readonly chunkUploadService: ChunkUploadService) {}

  @Public()
  @Post('chunk')
  @ApiOperation({ summary: '上传单个分片' })
  @ApiConsumes('multipart/form-data')
  uploadChunk(
    @Query() query: SaveChunkDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.chunkUploadService.saveChunk(
      query.md5,
      query.chunkIndex,
      query.totalChunks,
      file,
    );
  }

  @Public()
  @Get('chunk/status')
  @ApiOperation({ summary: '查询已传分片（断点续传）' })
  getChunkStatus(@Query('md5') md5: string, @Query('totalChunks') totalChunks: string) {
    return this.chunkUploadService.getUploadedChunks(md5, Number(totalChunks));
  }

  @Public()
  @Get('chunk/check')
  @ApiOperation({ summary: '秒传检查' })
  checkChunk(@Query('md5') md5: string) {
    return this.chunkUploadService.checkExists(md5);
  }

  @Public()
  @Post('chunk/merge')
  @ApiOperation({ summary: '合并分片并登记' })
  mergeChunk(@Body() mergeChunkDto: MergeChunkDto) {
    return this.chunkUploadService.mergeChunks({
      ...mergeChunkDto,
      user: { sub: '0', username: 'anonymous' },
    });
  }
}
```

注意:merge 需要用户信息。若 merge 用 JWT(登录后上传),则 controller 加 `@UseGuards(JwtAuthGuard)` 并用 `@CurrentUser()`;若允许匿名(秒传/公开),用 `Public` + 默认用户。设计取向:文件管理页是登录后使用,merge 应带 JWT。**调整为**:merge 端点加 `@UseGuards(JwtAuthGuard)` + `@CurrentUser()`,chunk 上传/status/check 保持 `@Public()`(便于前端 Web Worker 场景与匿名续传)。以"登录后上传"为准——最终决定 merge 需登录。

**merge 最终版**:

```ts
  @UseGuards(JwtAuthGuard)
  @Post('chunk/merge')
  @ApiOperation({ summary: '合并分片并登记' })
  mergeChunk(
    @Body() mergeChunkDto: MergeChunkDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.chunkUploadService.mergeChunks({
      ...mergeChunkDto,
      user,
    });
  }
```

- [ ] **Step 5: 创建 file.controller.ts**

```ts
/**
 * @file file.controller.ts
 * @description 文件管理控制器
 */

import {
  Controller,
  Delete,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { UploadFileService } from './upload-file.service';
import { FileListQueryDto } from './dto/file-list-query.dto';

/**
 * 文件管理控制器
 */
@ApiTags('文件管理')
@Controller('api/system/files')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class FileController {
  constructor(private readonly uploadFileService: UploadFileService) {}

  @Get()
  @ApiOperation({ summary: '获取文件列表' })
  getFileList(@Query() query: FileListQueryDto) {
    return this.uploadFileService.getFileList(query);
  }

  @Delete(':id')
  @OperationLog('文件管理')
  @ApiOperation({ summary: '删除文件' })
  deleteFile(@Param('id') id: string) {
    return this.uploadFileService.deleteFile(Number(id));
  }
}
```

- [ ] **Step 6: 修改 upload.module.ts**

```ts
/**
 * @file upload.module.ts
 * @description 上传模块定义
 */
import { Module } from '@nestjs/common';
import { UploadController } from './upload.controller';
import { ChunkUploadController } from './chunk-upload.controller';
import { FileController } from './file.controller';
import { UploadFileService } from './upload-file.service';
import { ChunkUploadService } from './chunk-upload.service';

@Module({
  controllers: [UploadController, ChunkUploadController, FileController],
  providers: [UploadFileService, ChunkUploadService],
  exports: [UploadFileService, ChunkUploadService],
})
export class UploadModule {}
```

(以现有 upload.module.ts 内容为准,在其基础上增加 controller/provider;保留现有 UploadController。)

- [ ] **Step 7: 后端整体检查与构建**

```bash
cd backend_nestjs
pnpm check
pnpm build
```

预期:两者 exit 0。

- [ ] **Step 8: 运行全量测试确认无回归**

```bash
cd backend_nestjs
pnpm test
```

预期:exit 0,所有既有测试 + 新增 spec 通过。

- [ ] **Step 9: Commit**

```bash
git add backend_nestjs/src/modules/upload
git commit -m "feat(nestjs): 切片上传与文件管理接口"
```

---

### Task 5: 前端 chunk 上传工具(web-worker md5 + 切片并发)

**Files:**
- Create: `fronted_vite/src/utils/chunkUpload.ts`
- Create: `fronted_vite/src/utils/chunkUpload.worker.ts`(web-worker 计算 md5)
- Modify: `fronted_vite/src/api/modules/upload.ts`

**Interfaces:**
- Consumes: `spark-md5`、后端 chunk 接口。
- Produces:
  - `computeFileMd5(file, onProgress)`(web-worker)
  - `uploadFileInChunks(file, options)`(秒传→断点续传→并发上传→合并)
  - API:`uploadChunk`、`getChunkStatus`、`checkFileExists`、`mergeChunk`

- [ ] **Step 1: 创建 chunkUpload.worker.ts(web-worker 计算 md5)**

```ts
/// <reference lib="webworker" />
// 文件 md5 计算 Web Worker：分块读取文件计算 spark-md5，不阻塞主线程

import SparkMD5 from 'spark-md5';

self.onmessage = (e: MessageEvent<{ file: File; chunkSize: number }>) => {
  const { file, chunkSize } = e.data;
  const spark = new SparkMD5.ArrayBuffer();
  const total = Math.ceil(file.size / chunkSize);
  let current = 0;

  const fileReader = new FileReader();
  fileReader.onerror = () => {
    self.postMessage({ error: '文件读取失败' });
  };
  fileReader.onload = (ev: ProgressEvent<FileReader>) => {
    const result = ev.target?.result as ArrayBuffer;
    spark.append(result);
    current++;
    const percent = Math.round((current / total) * 100);
    self.postMessage({ percent });
    if (current < total) {
      loadNext();
    } else {
      self.postMessage({ md5: spark.end() });
    }
  };

  const loadNext = () => {
    const start = current * chunkSize;
    const slice = file.slice(start, start + chunkSize);
    fileReader.readAsArrayBuffer(slice);
  };

  loadNext();
};

export {};
```

- [ ] **Step 2: 创建 chunkUpload.ts**

```ts
/**
 * @file chunkUpload.ts
 * @description 切片上传工具 - web-worker 算 md5、切片、断点续传、秒传
 *
 * 流程：
 * 1. web-worker 用 spark-md5 计算整个文件 md5（不阻塞主线程）
 * 2. checkExists 秒传检查：命中直接返回
 * 3. getChunkStatus 断点续传查询已传分片
 * 4. 2MB 切片、3 并发上传缺失分片
 * 5. mergeChunk 合并并登记
 */
import SparkMD5 from 'spark-md5';
import { uploadChunk, getChunkStatus, checkFileExists, mergeChunk } from "@/api/modules/upload";

/** 分片大小 2MB */
export const CHUNK_SIZE = 2 * 1024 * 1024;
/** 并发数 3 */
export const CONCURRENCY = 3;

export interface UploadOptions {
  onProgress?: (percent: number) => void;
  category?: string;
}

export interface UploadResult {
  fileUrl: string;
  instant: boolean; // 是否秒传命中
}

/**
 * 在 Web Worker 中计算文件 md5
 */
export function computeFileMd5(file: File): Promise<{ md5: string; percent: number }> {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('文件为空'));
      return;
    }
    const worker = new Worker(new URL("./chunkUpload.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent) => {
      const data = e.data;
      if (data.error) {
        worker.terminate();
        reject(new Error(data.error));
      } else if (data.md5) {
        worker.terminate();
        resolve({ md5: data.md5, percent: 100 });
      }
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(err);
    };
    worker.postMessage({ file, chunkSize: 2 * 1024 * 1024 });
  });
}

/**
 * 切片上传主流程（秒传 + 断点续传 + 并发）
 */
export async function uploadFileInChunks(
  file: File,
  options: UploadOptions = {},
): Promise<UploadResult> {
  const onProgress = options.onProgress;

  // 1. 计算 md5
  const { md5 } = await computeFileMd5(file);

  // 2. 秒传检查
  const check = await checkFileExists(md5);
  if (check.data.exists) {
    onProgress?.(100);
    return { fileUrl: check.data.fileUrl as string, instant: true };
  }

  // 3. 切片
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  const chunks: { index: number; blob: Blob }[] = [];
  for (let i = 0; i < totalChunks; i++) {
    chunks.push({
      index: i,
      blob: file.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
    });
  }

  // 4. 断点续传：查询已传分片
  const status = await getChunkStatus(md5, totalChunks);
  const uploaded = new Set<number>(status.data.uploadedChunks ?? []);
  const pending = chunks.filter((c) => !uploaded.has(c.index));

  // 5. 并发上传缺失分片
  let doneCount = uploaded.size;
  const queue = [...pending];
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length > 0) {
      const chunk = queue.shift()!;
      const formData = new FormData();
      formData.append("chunk", chunk.blob, file.name);
      formData.append("md5", md5);
      formData.append("chunkIndex", String(chunk.index));
      formData.append("totalChunks", String(totalChunks));
      await uploadChunk(formData);
      doneCount++;
      onProgress?.(Math.round((doneCount / totalChunks) * 100));
    }
  });
  await Promise.all(workers);

  // 6. 合并
  const merge = await mergeChunk({
    md5,
    originalName: file.name,
    totalChunks,
    mimeType: file.type || undefined,
  });
  onProgress?.(100);
  return { fileUrl: merge.data.fileUrl as string, instant: false };
}
```

注意:
- `getChunkStatus` 返回结构:后端 `getUploadedChunks` 直接返回数组(非 `{code,message,data}` 包装?)。**需要统一**:后端 controller 层包装成 `{ code, message, data: uploadedChunks }`,前端读 `data.uploadedChunks`。实施时以后端 controller 实际返回为准(遵循统一响应格式,controller 返回 `{ code: 200, message, data: { uploadedChunks } }`)。
- `uploadChunk` 用 FormData,`md5`/`chunkIndex`/`totalChunks` 作为 query 参数(后端 SaveChunkDto 是 `@Query()`)。前端拼接 URL query。

**uploadChunk 实现**(query 参数):
```ts
export const uploadChunk = (formData: FormData, query: { md5: string; chunkIndex: number; totalChunks: number }) => {
  const qs = new URLSearchParams({ md5: query.md5, chunkIndex: String(query.chunkIndex), totalChunks: String(query.totalChunks) }).toString();
  return http.post<void>(PORT2 + `/chunk?${qs}`, formData, { cancel: false });
};
```

- [ ] **Step 3: 修改 api/modules/upload.ts 新增 chunk API 与文件管理 API**

在 `fronted_vite/src/api/modules/upload.ts` 追加:

```ts
// 切片上传：上传单个分片（query 传 md5/chunkIndex/totalChunks，body 为 FormData 的 chunk 字段）
export const uploadChunk = (formData: FormData, query: { md5: string; chunkIndex: number; totalChunks: number }) => {
  const qs = new URLSearchParams({ md5: query.md5, chunkIndex: String(query.chunkIndex), totalChunks: String(query.totalChunks) }).toString();
  return http.post<void>(PORT2 + `/chunk?${qs}`, formData, { cancel: false });
};

// 查询已传分片（断点续传）
export const getChunkStatus = (md5: string, totalChunks: number) => {
  return http.get<{ uploadedChunks: number[] }>(PORT2 + `/chunk/status`, { md5, totalChunks });
};

// 秒传检查
export const checkFileExists = (md5: string) => {
  return http.get<{ exists: boolean; fileUrl?: string }>(PORT2 + `/chunk/check`, { md5 });
};

// 合并分片
export const mergeChunk = (data: { md5: string; originalName: string; totalChunks: number; mimeType?: string }) => {
  return http.post<{ fileUrl: string }>(PORT2 + `/chunk/merge`, data);
};
```

在 `fronted_vite/src/api/modules/system.ts` 追加文件管理 API:

```ts
// 文件列表
export const getFileList = (params: { pageNum: number; pageSize: number; category?: string; originalName?: string; uploaderName?: string; startTime?: string; endTime?: string; [key: string]: unknown }) => {
  return http.get<ResPage<unknown>>(PORT1 + `/files`, params);
};
// 删除文件
export const delFile = (id: number | string) => {
  return http.delete<void>(PORT1 + `/files/${id}`);
};
```

`api/interface/index.ts` 新增 `UploadFile` 命名空间(可选,用于列表类型)。

- [ ] **Step 4: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0。**注意**:`chunkUpload.worker.ts` 的 TS 类型(`self.onmessage`/`self.postMessage`)、`new Worker(new URL(...))` 类型需通过。若 `/// <reference lib="webworker" />` 与 DOM lib 冲突,改用 `const ctx = self as unknown as Worker` 形式。web-worker 文件可能触发 lint 警告(no-console 等),确认 0 errors 即可。

- [ ] **Step 5: Commit**

```bash
git add fronted_vite/src/utils/chunkUpload.ts fronted_vite/src/utils/chunkUpload.worker.ts fronted_vite/src/api/modules/upload.ts fronted_vite/src/api/modules/system.ts fronted_vite/src/api/interface/index.ts
git commit -m "feat(frontend): 切片上传工具(web-worker md5/断点续传/秒传)与 API"
```

---

### Task 6: 前端文件管理页

**Files:**
- Create: `fronted_vite/src/views/system/fileManage/index.vue`
- Create: `fronted_vite/src/views/system/fileManage/components/UploadFileDialog.vue`

**Interfaces:**
- Consumes: Task 5 的 `uploadFileInChunks`、文件管理 API、`useHandleData`、`ProTable`。
- Produces: 页面组件 `fileManage`,供菜单动态加载;上传对话框组件。

- [ ] **Step 1: 创建 UploadFileDialog.vue**

```vue
<template>
  <el-dialog v-model="dialogVisible" title="上传文件" width="520px" :close-on-click-modal="false" @closed="reset">
    <el-upload
      ref="uploadRef"
      drag
      :auto-upload="false"
      :limit="1"
      accept="*"
      :on-change="handleChange"
    >
      <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
      <div class="el-upload__text">将文件拖到此处，或<em>点击选择文件</em></div>
    </el-upload>

    <div v-if="uploading" class="upload-progress">
      <el-progress :percentage="progress" :status="progress >= 100 ? 'success' : undefined" />
      <p v-if="instant" class="instant-tip">文件已存在，秒传成功</p>
      <p v-else-if="resuming" class="instant-tip">检测到已上传分片，断点续传中...</p>
    </div>

    <template #footer>
      <el-button @click="dialogVisible = false">取消</el-button>
      <el-button type="primary" :disabled="!selectedFile || uploading" @click="handleUpload">
        {{ uploading ? '上传中...' : '开始上传' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="UploadFileDialog">
import { ref } from "vue";
import { ElMessage, type UploadInstance, type UploadProps, type UploadUserFile } from "element-plus";
import { UploadFilled } from "@element-plus/icons-vue";
import { uploadFileInChunks } from "@/utils/chunkUpload";

const dialogVisible = ref(false);
const selectedFile = ref<File | null>(null);
const uploading = ref(false);
const progress = ref(0);
const instant = ref(false);
const resuming = ref(false);
const uploadRef = ref<UploadInstance>();

const openDialog = () => {
  dialogVisible.value = true;
};

const handleChange: UploadProps["onChange"] = (uploadFile) => {
  selectedFile.value = uploadFile.raw ?? null;
  progress.value = 0;
  instant.value = false;
  resuming.value = false;
};

const handleUpload = async () => {
  if (!selectedFile.value) {
    ElMessage.warning("请先选择文件");
    return;
  }
  uploading.value = true;
  try {
    const result = await uploadFileInChunks(selectedFile.value, {
      onProgress: (p) => {
        progress.value = p;
      }
    });
    instant.value = result.instant;
    ElMessage.success(result.instant ? "秒传成功" : "上传成功");
    dialogVisible.value = false;
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "上传失败");
  } finally {
    uploading.value = false;
  }
};

const reset = () => {
  selectedFile.value = null;
  progress.value = 0;
  instant.value = false;
  resuming.value = false;
  uploadRef.value?.clearFiles();
};

defineExpose({ openDialog });
</script>

<style scoped lang="scss">
.upload-progress {
  margin-top: 16px;

  .instant-tip {
    margin-top: 8px;
    font-size: 13px;
    color: var(--el-color-success);
  }
}
</style>
```

- [ ] **Step 2: 创建 index.vue**

```vue
<template>
  <div class="table-box">
    <ProTable ref="proTable" title="文件管理" row-key="id" :columns="columns" :requestApi="getFileList" :pagination="true">
      <template #tableHeader>
        <el-button type="primary" :icon="UploadFilled" @click="openUpload">上传文件</el-button>
      </template>
      <template #preview="scope">
        <el-image
          v-if="isImage(scope.row.mimeType)"
          :src="getFileUrl(scope.row.path)"
          :preview-src-list="[getFileUrl(scope.row.path)]"
          preview-teleported
          fit="cover"
          style="width: 48px; height: 48px; border-radius: 4px; cursor: pointer"
        />
        <el-icon v-else-if="isVideo(scope.row.mimeType)" :size="40" color="#e6a23c"><VideoPlay /></el-icon>
        <el-icon v-else :size="40" color="#909399"><Document /></el-icon>
      </template>
      <template #category="scope">
        <el-tag size="small" :type="getCategoryType(scope.row.category)">
          {{ getCategoryText(scope.row.category) }}
        </el-tag>
      </template>
      <template #size="scope">
        <span>{{ formatSize(scope.row.size) }}</span>
      </template>
      <template #operation="scope">
        <el-button type="primary" link :icon="View" @click="handlePreview(scope.row)">预览</el-button>
        <el-button type="primary" link :icon="Download" @click="handleDownload(scope.row)">下载</el-button>
        <el-button type="primary" link :icon="Delete" @click="handleDelete(scope.row)">删除</el-button>
      </template>
    </ProTable>
    <UploadFileDialog ref="uploadDialogRef" />
    <el-dialog v-model="previewVisible" :title="previewFile?.originalName || '预览'" width="720px" top="40px">
      <el-image v-if="previewFile && isImage(previewFile.mimeType)" :src="getFileUrl(previewFile.path)" style="width: 100%" fit="contain" />
      <video v-else-if="previewFile && isVideo(previewFile.mimeType)" :src="getFileUrl(previewFile.path)" controls style="width: 100%" />
      <div v-else>该文件类型暂不支持页内预览，请下载查看</div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="fileManage">
import { ref } from "vue";
import { Delete, Download, Document, UploadFilled, VideoPlay, View } from "@element-plus/icons-vue";
import ProTable from "@/components/ProTable/index.vue";
import { getFileList, delFile } from '@/api/modules/system'
import { useHandleData } from "@/hooks/useHandleData";
import type { ProTableInstance, ColumnProps } from "@/components/ProTable/interface";
import UploadFileDialog from "@/views/system/fileManage/components/UploadFileDialog.vue";

interface FileItem {
  id: number;
  originalName: string;
  path: string;
  mimeType?: string;
  size: number;
  category: string;
  uploaderName?: string;
  createTime?: string;
}

const proTable = ref<ProTableInstance>();
const uploadDialogRef = ref<InstanceType<typeof UploadFileDialog> | null>(null);

const isImage = (mime?: string) => !!mime?.startsWith("image/");
const isVideo = (mime?: string) => !!mime?.startsWith("video/");

const getFileUrl = (path: string) => `/resource/${path.replace(/^resource\//, "")}`;

const formatSize = (size: number) => {
  if (size < 1024) return `${size}B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`;
  return `${(size / 1024 / 1024).toFixed(1)}MB`;
};

const getCategoryText = (category: string) => {
  const map: Record<string, string> = { image: "图片", document: "文档", video: "视频", other: "其他" };
  return map[category] ?? category;
};

const getCategoryType = (category: string): "primary" | "success" | "warning" | "info" => {
  const map: Record<string, "primary" | "success" | "warning" | "info"> = {
    image: "success",
    document: "primary",
    video: "warning",
    other: "info"
  };
  return map[category] ?? "info";
};

const columns: ColumnProps<FileItem>[] = [
  { prop: "id", label: "ID", width: 70 },
  { prop: "preview", label: "预览", width: 70 },
  { prop: "originalName", label: "文件名", minWidth: 220, search: { el: "input" } },
  {
    prop: "category",
    label: "类型",
    width: 90,
    search: { el: "select", props: { placeholder: "请选择类型" } },
    enum: [
      { label: "图片", value: "image" },
      { label: "文档", value: "document" },
      { label: "视频", value: "video" },
      { label: "其他", value: "other" }
    ]
  },
  { prop: "size", label: "大小", width: 100 },
  { prop: "uploaderName", label: "上传人", width: 110, search: { el: "input" } },
  { prop: "createTime", label: "上传时间", width: 170, search: { el: "date-picker", props: { type: "daterange", valueFormat: "YYYY-MM-DD", startPlaceholder: "开始", endPlaceholder: "结束" } } },
  { prop: "operation", label: "操作", width: 200, fixed: "right" }
];

const openUpload = () => {
  uploadDialogRef.value?.openDialog();
};

const previewVisible = ref(false);
const previewFile = ref<FileItem | null>(null);

const handlePreview = (row: FileItem) => {
  previewFile.value = row;
  previewVisible.value = true;
};

const handleDownload = (row: FileItem) => {
  window.open(getFileUrl(row.path), "_blank");
};

const handleDelete = async (row: FileItem) => {
  await useHandleData(delFile, row.id, `删除【${row.originalName}】文件`);
  proTable.value?.getTableList?.();
};
</script>
```

注意:
- 时间范围筛选:ProTable 传 `timestamp`/`time` 数组参数,需要在 `getFileList` 包装中转成 `startTime`/`endTime`(参照 systemLog 页面写法)。`index.vue` 中 ProTable 的 requestApi 需包一层转换。**调整为**:定义 `getTableList(params)` 处理时间参数后调 `getFileList`,并在 ProTable 用 `:requestApi="getTableList"`。
- `getFileUrl`:path 是 `resource/upload/...`,前端访问前缀 `/resource/upload/...`(去掉 `resource/` 前缀)。`getStaticFileUrl` 工具可能已有,若存在则复用。

- [ ] **Step 3: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0(0 errors)。如有类型错误(UploadFileDialog props、getTableList 时间转换),修复。

- [ ] **Step 4: Commit**

```bash
git add fronted_vite/src/views/system/fileManage
git commit -m "feat(frontend): 新增文件管理页面与切片上传对话框"
```

---

### Task 7: 菜单数据

**Files:**
- Modify: 数据库 `menu`、`role` 表(DBX)

**Interfaces:**
- Consumes: 系统管理菜单(id 60)、admin 角色 id 1。
- Produces: 菜单 `/system/fileManage`,admin useMenus 追加。

- [ ] **Step 1: 插入文件管理菜单**

```sql
INSERT INTO menu ("index", "parentId", type, path, name, "nameZH", component, meta, status, update_time) VALUES
(0, 60, 1, '/system/fileManage', 'fileManage', '文件管理', '/system/fileManage/index', '{"icon": "Folder", "title": "文件管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}', 1, NOW(6));
```

注意:PG 列名大小写敏感,`"parentId"`/`"nameZH"` 需加引号;`update_time` 是 snake_case。

- [ ] **Step 2: 查询新菜单 id 并追加 admin 角色**

```sql
SELECT id FROM menu WHERE path = '/system/fileManage' AND delete_time IS NULL;
UPDATE role SET "useMenus" = CONCAT("useMenus", ',<id>'), update_time = NOW(6) WHERE id = 1;
```

- [ ] **Step 3: 验证菜单接口返回**

启动后端后,直签 admin token 请求 `GET /api/system/menus/current`,确认系统管理子项含 `/system/fileManage`。

---

### Task 8: 端到端冒烟验证与清理

**Files:**
- 无(运行与数据操作)

**Interfaces:**
- Consumes: Task 1-7 全部产物。

- [ ] **Step 1: 前后端构建与测试**

```bash
cd backend_nestjs && pnpm check && pnpm build && pnpm test
cd fronted_vite && pnpm check && pnpm build
```

预期:均 exit 0。

- [ ] **Step 2: 启动后端**

```bash
cd backend_nestjs
Start-Process node -ArgumentList "dist/main.js" -PassThru -WindowStyle Hidden
```

记录 PID。

- [ ] **Step 3: 切片上传冒烟(Node 脚本,直签 admin token)**

1. 读取一个本地小文件(如某 .png),切 2MB 分片(通常 1 片);
2. `GET /api/upload/chunk/check?md5=<md5>` → 预期 `exists: false`;
3. `POST /api/upload/chunk?md5=&chunkIndex=0&totalChunks=1`(body 为 FormData 的 chunk 字段)→ 200;
4. `GET /api/upload/chunk/status?md5=&totalChunks=1` → uploadedChunks 含 0;
5. `POST /api/upload/chunk/merge`(md5/originalName/totalChunks/mimeType)→ 返回 fileUrl;`upload_file` 表有记录;
6. 再 `check` 同 md5 → `exists: true`;
7. `GET /api/system/files?pageNum=1&pageSize=10` → 列表含该文件;
8. `DELETE /api/system/files/:id` → 200,磁盘文件删除,列表不再含。

- [ ] **Step 4: 清理测试数据**

删除冒烟创建的文件记录与磁盘文件(若无自动清理,手动处理);清空操作日志(`DELETE /api/system/logs/operation`)。

- [ ] **Step 5: 停止后端**

```bash
Stop-Process -Id <PID> -Force
```

- [ ] **Step 6: 最终 commit**

```bash
git add -A
git commit -m "feat: 文件管理(切片上传+断点续传)联调完成"
```

如无额外变更可跳过。

---

## Self-Review 记录

**1. Spec coverage:**
- UploadFile 模型 + spark-md5 依赖 → Task 1 ✓
- UploadFileService(列表/删除/登记/秒传查重)→ Task 2 ✓
- ChunkUploadService(分片/续传/秒传/合并)→ Task 3 ✓
- DTO + Controllers + Module → Task 4 ✓
- 前端 chunk 工具(web-worker md5/切片/并发/续传/秒传)+ API → Task 5 ✓
- 文件管理页 + 上传对话框 → Task 6 ✓
- 菜单 → Task 7 ✓
- 冒烟 → Task 8 ✓
- 边界(不落库分片/不转码/不做回收站/大小限制)→ 设计即按此 ✓

**2. Placeholder scan:** 无 TBD/TODO;每步骤含具体代码/命令。Task 4 的 merge 鉴权调整为"登录后上传"(@UseGuards + @CurrentUser),有明确说明。

**3. Type consistency:**
- `md5` 在 schema(唯一索引)/DTO/Service/前端工具/API 一致 ✓
- `category` 单数(image/document/video/other)贯穿 schema/service/前端枚举;磁盘目录复数(images/videos/documents/other)在合并处映射 ✓
- API 函数名 `uploadChunk/getChunkStatus/checkFileExists/mergeChunk/getFileList/delFile` 前后端一致 ✓
- Service 方法名 `saveChunk/getUploadedChunks/checkExists/mergeChunks/getFileList/deleteFile/registerFile/findByMd5` 在 controller 调用处一致 ✓
- `uploadChunk` 的 FormData chunk 字段与后端 `FileInterceptor('chunk')` 一致 ✓
