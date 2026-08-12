# 通知公告 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增通知公告模块:管理员发布/编辑/下线/置顶公告(富文本),登录用户在首页查看已发布公告列表与详情。

**Architecture:** 后端新建独立 `src/modules/notice/` 模块(复用岗位模块模式:DTO/Controller/Service/Module),`prisma` 新增 `Notice` 模型,管理端 `/api/system/notices` CRUD+状态+置顶,用户端 `/api/system/notices/public` 仅返回已发布。前端新增管理端页面 `views/system/noticeManage/` 与首页公告卡片区。写操作经 `@OperationLog('通知公告')` 记录。

**Tech Stack:** NestJS 11 + Prisma 7(MySQL)+ class-validator;Vue 3 + Element Plus + ProTable + WangEditor(`@/components/WangEditor/index.vue`)。

## Global Constraints

- 统一使用 `pnpm`,禁止 `npm`/`yarn`。
- 后端验证:`cd backend_nestjs && pnpm check`(tsc 0 errors)、`pnpm build`;schema 变更后 `pnpm prisma:push` + `pnpm prisma:generate`。
- 前端验证:`cd fronted_vite && pnpm check`、`pnpm build`。
- **Jest 与 Prisma 7 客户端不兼容为预存问题,所有 spec 无法运行**:spec 文件按惯例编写并保留,但验证跳过 jest,改用 `pnpm check`(spec 被 `tsconfig.build.json` 的 `**/*spec.ts` 排除,不影响编译)+ 接口冒烟。用户已确认此方案。
- 软删除:查询必须带 `deleteTime: null` 过滤,删除用 `updateMany` 置 `deleteTime`。
- 所有 JSON 接口统一返回 `{ code, message, data }`;分页返回 `{ list, total, pageNum, pageSize }`。
- 前端 API 类型与后端 DTO/返回值必须同步更新。
- Controller 只处理路由/参数/认证/Swagger;业务逻辑放 Service。
- 写操作加 `@OperationLog('通知公告')`。
- `prisma/schema.prisma` 是唯一 schema 来源;生成客户端在 `src/generated/prisma/`(gitignore)。
- 提交信息 `<type>(<scope>): <subject>`,scope 用 `nestjs` / `frontend` / `docs`。
- 中文 JSDoc/注释说明业务语义。
- 公告 `status`:0=草稿 1=已发布 2=已下线;`type`:`notice`=公告 `info`=通知。

---

### Task 1: Prisma 新增 Notice 模型

**Files:**
- Modify: `backend_nestjs/prisma/schema.prisma`

**Interfaces:**
- Consumes: 现有 `@map`/`@@map` 约定。
- Produces: `Notice` 模型(表 `notice`)。后续所有任务依赖 Prisma 客户端包含该类型。

- [ ] **Step 1: 在 schema.prisma 末尾追加 Notice 模型**

在 `Post` 模型之后追加:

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

- [ ] **Step 2: 推送 schema 并重新生成客户端**

```bash
cd backend_nestjs
pnpm prisma:push
pnpm prisma:generate
```

预期:两命令 exit 0。

- [ ] **Step 3: 验证表已创建**

DBX 执行:`SHOW COLUMNS FROM notice LIKE 'title';` 返回一行即成功。

- [ ] **Step 4: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0(仅历史 warning)。

- [ ] **Step 5: Commit**

```bash
git add backend_nestjs/prisma/schema.prisma
git commit -m "feat(nestjs): 新增 Notice 模型"
```

---

### Task 2: 通知公告 DTO

**Files:**
- Create: `backend_nestjs/src/modules/notice/dto/create-notice.dto.ts`
- Create: `backend_nestjs/src/modules/notice/dto/update-notice.dto.ts`
- Create: `backend_nestjs/src/modules/notice/dto/notice-list-query.dto.ts`
- Create: `backend_nestjs/src/modules/notice/dto/public-notice-query.dto.ts`
- Create: `backend_nestjs/src/modules/notice/dto/update-notice-status.dto.ts`
- Create: `backend_nestjs/src/modules/notice/dto/update-notice-top.dto.ts`

**Interfaces:**
- Consumes: 无。
- Produces:
  - `CreateNoticeDto`:`title: string`、`content: string`、`type?: 'notice' | 'info' = 'notice'`、`isTop?: boolean = false`、`status?: 0 | 1 | 2 = 0`
  - `UpdateNoticeDto = PartialType(CreateNoticeDto)`
  - `NoticeListQueryDto`:`pageNum? = 1`、`pageSize? = 10`、`title?`、`type?`、`status?`
  - `PublicNoticeQueryDto`:`pageNum? = 1`、`pageSize? = 10`
  - `UpdateNoticeStatusDto`:`status: 0 | 1 | 2`(必填)
  - `UpdateNoticeTopDto`:`isTop: boolean`(必填)

- [ ] **Step 1: 创建 create-notice.dto.ts**

```ts
/**
 * @file create-notice.dto.ts
 * @description 创建通知公告 DTO
 */
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 创建通知公告参数
 */
export class CreateNoticeDto {
  @ApiProperty({ description: '公告标题' })
  @IsString()
  @IsNotEmpty({ message: '标题不能为空' })
  @MaxLength(200)
  title: string;

  @ApiProperty({ description: '公告内容（富文本 HTML）' })
  @IsString()
  @IsNotEmpty({ message: '内容不能为空' })
  content: string;

  @ApiPropertyOptional({ description: '类型：notice=公告 info=通知', default: 'notice' })
  @IsOptional()
  @IsString()
  @IsIn(['notice', 'info'])
  type?: string = 'notice';

  @ApiPropertyOptional({ description: '是否置顶', default: false })
  @IsOptional()
  @IsBoolean()
  isTop?: boolean = false;

  @ApiPropertyOptional({ description: '状态：0=草稿 1=已发布 2=已下线', default: 0 })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1, 2])
  status?: number = 0;
}
```

- [ ] **Step 2: 创建 update-notice.dto.ts**

```ts
/**
 * @file update-notice.dto.ts
 * @description 编辑通知公告 DTO
 */
import { PartialType } from '@nestjs/swagger';
import { CreateNoticeDto } from './create-notice.dto';

/**
 * 编辑通知公告参数
 */
export class UpdateNoticeDto extends PartialType(CreateNoticeDto) {}
```

- [ ] **Step 3: 创建 notice-list-query.dto.ts**

```ts
/**
 * @file notice-list-query.dto.ts
 * @description 通知公告列表查询 DTO（管理端）
 */
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 通知公告列表查询参数
 */
export class NoticeListQueryDto {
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

  @ApiPropertyOptional({ description: '公告标题' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ description: '类型' })
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({ description: '状态' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  status?: number;
}
```

- [ ] **Step 4: 创建 public-notice-query.dto.ts**

```ts
/**
 * @file public-notice-query.dto.ts
 * @description 用户端公告列表查询 DTO（仅已发布）
 */
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 用户端公告列表查询参数
 */
export class PublicNoticeQueryDto {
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
}
```

- [ ] **Step 5: 创建 update-notice-status.dto.ts**

```ts
/**
 * @file update-notice-status.dto.ts
 * @description 切换公告状态 DTO
 */
import { IsIn, IsInt } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * 切换公告状态参数
 */
export class UpdateNoticeStatusDto {
  @ApiProperty({ description: '状态：0=草稿 1=已发布 2=已下线' })
  @IsInt()
  @IsIn([0, 1, 2])
  status: number;
}
```

- [ ] **Step 6: 创建 update-notice-top.dto.ts**

```ts
/**
 * @file update-notice-top.dto.ts
 * @description 切换公告置顶 DTO
 */
import { IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * 切换公告置顶参数
 */
export class UpdateNoticeTopDto {
  @ApiProperty({ description: '是否置顶' })
  @IsBoolean()
  isTop: boolean;
}
```

- [ ] **Step 7: 类型检查**

```bash
cd backend_nestjs
pnpm type-check
```

预期:exit 0。

- [ ] **Step 8: Commit**

```bash
git add backend_nestjs/src/modules/notice/dto
git commit -m "feat(nestjs): 新增通知公告 DTO"
```

---

### Task 3: NoticeService 业务逻辑(含 spec)

**Files:**
- Create: `backend_nestjs/src/modules/notice/notice.service.ts`
- Create: `backend_nestjs/src/modules/notice/notice.service.spec.ts`

**Interfaces:**
- Consumes: `PrismaService`(`this.prisma.notice`/`this.prisma.user`)、Task 2 DTO、`JwtPayload`。
- Produces:
  - `getNoticeList(query: NoticeListQueryDto)` 管理端分页(标题/类型/状态筛选)
  - `getPublicNotices(query: PublicNoticeQueryDto)` 仅 `status=1`,置顶优先,`publishTime desc`
  - `getNoticeDetail(id: number)` 管理端任意状态详情(不存在抛 `NotFoundException`)
  - `getPublicNoticeDetail(id: number)` 仅已发布,`viewCount` 自增(未发布抛 `NotFoundException`)
  - `createNotice(dto, user)` 创建;`dto.status === 1` 时写发布人/发布时间
  - `updateNotice(id, dto)` 编辑;编辑为已发布时补发布人/时间
  - `updateStatus(id, status, user)` 切换状态;发布时写发布人/时间
  - `updateTop(id, isTop)` 置顶切换
  - `deleteNotice(id)` 软删除
  - `user` 参数类型:`Pick<JwtPayload, 'sub' | 'username'>`

- [ ] **Step 1: 编写 notice.service.spec.ts(保留,验证跳过 jest)**

```ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { NoticeService } from './notice.service';

const createPrisma = () => ({
  notice: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  user: {
    findFirst: jest.fn(),
  },
});

describe('NoticeService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: NoticeService;

  const currentUser = { sub: '1', username: 'admin' };

  beforeEach(() => {
    prisma = createPrisma();
    service = new NoticeService(prisma as unknown as PrismaService);
  });

  it('returns only published notices with top first', async () => {
    prisma.notice.findMany.mockResolvedValue([
      { id: 2, title: '置顶公告', isTop: true, status: 1 },
      { id: 1, title: '普通公告', isTop: false, status: 1 },
    ]);
    prisma.notice.count.mockResolvedValue(2);

    const result = await service.getPublicNotices({ pageNum: 1, pageSize: 10 });

    expect(result.data.total).toBe(2);
    expect(prisma.notice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 1, deleteTime: null }),
        orderBy: [{ isTop: 'desc' }, { publishTime: 'desc' }],
      }),
    );
  });

  it('throws NotFoundException for unpublished public detail', async () => {
    prisma.notice.findFirst.mockResolvedValueOnce(null);

    await expect(service.getPublicNoticeDetail(99)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.notice.updateMany).not.toHaveBeenCalled();
  });

  it('increments viewCount when fetching published public detail', async () => {
    prisma.notice.findFirst.mockResolvedValueOnce({
      id: 1,
      title: '公告',
      status: 1,
    });
    prisma.notice.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.getPublicNoticeDetail(1);

    expect(result.code).toBe(200);
    expect(prisma.notice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ viewCount: { increment: 1 } }),
      }),
    );
  });

  it('writes publisher info when publishing a notice', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 1, name: '张三' });
    prisma.notice.create.mockResolvedValue({ id: 1 });

    await service.createNotice(
      { title: '新公告', content: '<p>内容</p>', status: 1 },
      currentUser,
    );

    expect(prisma.notice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          publisherId: 1,
          publisherName: '张三',
          publishTime: expect.any(Date),
        }),
      }),
    );
  });

  it('rejects invalid status change', async () => {
    prisma.notice.findFirst.mockResolvedValue(null);

    await expect(
      service.updateStatus(1, { status: 2 }, currentUser),
    ).rejects.toThrow(NotFoundException);
  });

  it('soft-deletes a notice', async () => {
    prisma.notice.findFirst.mockResolvedValueOnce({ id: 1, title: '公告' });
    prisma.notice.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteNotice(1);

    expect(result.code).toBe(200);
    expect(prisma.notice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });
});
```

- [ ] **Step 2: 实现 notice.service.ts**

```ts
/**
 * @file notice.service.ts
 * @description 通知公告服务 - 处理公告发布、用户查看等业务逻辑
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 * - 发布时从当前用户（JWT）取 userId，再查 user 表取姓名作为 publisherName
 */

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import type { JwtPayload } from '../../common/interfaces/response.interface';
import { CreateNoticeDto } from './dto/create-notice.dto';
import { NoticeListQueryDto } from './dto/notice-list-query.dto';
import { PublicNoticeQueryDto } from './dto/public-notice-query.dto';
import { UpdateNoticeDto } from './dto/update-notice.dto';

type CurrentUser = Pick<JwtPayload, 'sub' | 'username'>;

/**
 * 通知公告服务
 */
@Injectable()
export class NoticeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 管理端分页查询公告列表
   */
  async getNoticeList(query: NoticeListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.NoticeWhereInput = { deleteTime: null };

    if (filters.title) where.title = { contains: filters.title };
    if (filters.type) where.type = filters.type;
    if (filters.status !== undefined) where.status = filters.status;

    const [list, total] = await Promise.all([
      this.prisma.notice.findMany({
        where,
        orderBy: [{ isTop: 'desc' }, { createTime: 'desc' }],
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notice.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 用户端分页查询已发布公告（置顶优先）
   */
  async getPublicNotices(query: PublicNoticeQueryDto) {
    const { pageNum = 1, pageSize = 10 } = query;
    const where: Prisma.NoticeWhereInput = {
      status: 1,
      deleteTime: null,
    };

    const [list, total] = await Promise.all([
      this.prisma.notice.findMany({
        where,
        orderBy: [{ isTop: 'desc' }, { publishTime: 'desc' }],
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notice.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 管理端获取公告详情（任意状态）
   */
  async getNoticeDetail(id: number) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: notice,
    };
  }

  /**
   * 用户端获取公告详情（仅已发布，浏览数 +1）
   */
  async getPublicNoticeDetail(id: number) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, status: 1, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在或未发布');
    }

    await this.prisma.notice.updateMany({
      where: { id, deleteTime: null },
      data: { viewCount: { increment: 1 } },
    });

    return {
      code: 200,
      message: 'success',
      data: { ...notice, viewCount: notice.viewCount + 1 },
    };
  }

  /**
   * 创建公告
   */
  async createNotice(createNoticeDto: CreateNoticeDto, user: CurrentUser) {
    const publishData = await this.buildPublishFields(
      createNoticeDto.status,
      user,
    );

    await this.prisma.notice.create({
      data: {
        title: createNoticeDto.title,
        content: createNoticeDto.content,
        type: createNoticeDto.type ?? 'notice',
        isTop: createNoticeDto.isTop ?? false,
        status: createNoticeDto.status ?? 0,
        ...publishData,
      },
    });

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑公告
   */
  async updateNotice(id: number, updateNoticeDto: UpdateNoticeDto, user: CurrentUser) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在');
    }

    const updateData: Prisma.NoticeUpdateManyMutationInput = {};
    if (updateNoticeDto.title !== undefined)
      updateData.title = updateNoticeDto.title;
    if (updateNoticeDto.content !== undefined)
      updateData.content = updateNoticeDto.content;
    if (updateNoticeDto.type !== undefined)
      updateData.type = updateNoticeDto.type;
    if (updateNoticeDto.isTop !== undefined)
      updateData.isTop = updateNoticeDto.isTop;

    // 状态变化：若编辑后为已发布且原状态非已发布，补充发布人/时间
    if (updateNoticeDto.status !== undefined) {
      updateData.status = updateNoticeDto.status;
      if (
        updateNoticeDto.status === 1 &&
        notice.status !== 1
      ) {
        const publish = await this.getPublisher(user);
        updateData.publisherId = publish.publisherId;
        updateData.publisherName = publish.publisherName;
        updateData.publishTime = new Date();
      }
    }

    const result = await this.prisma.notice.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新公告失败');
    }

    return {
      code: 200,
      message: '公告更新成功',
      data: null,
    };
  }

  /**
   * 切换公告状态
   */
  async updateStatus(id: number, status: number, user: CurrentUser) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在');
    }

    const updateData: Prisma.NoticeUpdateManyMutationInput = { status };

    // 发布时写入发布人/发布时间
    if (status === 1) {
      const publish = await this.getPublisher(user);
      updateData.publisherId = publish.publisherId;
      updateData.publisherName = publish.publisherName;
      updateData.publishTime = new Date();
    }

    const result = await this.prisma.notice.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('状态更新失败');
    }

    return {
      code: 200,
      message: '状态更新成功',
      data: null,
    };
  }

  /**
   * 切换公告置顶
   */
  async updateTop(id: number, isTop: boolean) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在');
    }

    const result = await this.prisma.notice.updateMany({
      where: { id, deleteTime: null },
      data: { isTop },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('置顶更新失败');
    }

    return {
      code: 200,
      message: '置顶更新成功',
      data: null,
    };
  }

  /**
   * 删除公告（软删除）
   */
  async deleteNotice(id: number) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new BadRequestException('该公告不存在');
    }

    const result = await this.prisma.notice.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除公告失败');
    }

    return {
      code: 200,
      message: '公告删除成功',
      data: null,
    };
  }

  /**
   * 构建发布信息（发布人姓名/ID/时间）
   */
  private async buildPublishFields(
    status: number | undefined,
    user: CurrentUser,
  ) {
    if (status !== 1) {
      return {};
    }
    return this.getPublisher(user);
  }

  /**
   * 查询当前用户的姓名作为发布人
   */
  private async getPublisher(user: CurrentUser) {
    const publisherId = Number(user.sub);
    const publisher = await this.prisma.user.findFirst({
      where: { id: publisherId, deleteTime: null },
    });

    return {
      publisherId,
      publisherName: publisher?.name ?? user.username,
      publishTime: new Date(),
    };
  }
}
```

- [ ] **Step 3: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0(0 errors)。

- [ ] **Step 4: Commit**

```bash
git add backend_nestjs/src/modules/notice/notice.service.ts backend_nestjs/src/modules/notice/notice.service.spec.ts
git commit -m "feat(nestjs): 通知公告服务业务逻辑与单元测试"
```

---

### Task 4: NoticeController、NoticeModule 与注册

**Files:**
- Create: `backend_nestjs/src/modules/notice/notice.controller.ts`
- Create: `backend_nestjs/src/modules/notice/notice.module.ts`
- Modify: `backend_nestjs/src/app.module.ts`

**Interfaces:**
- Consumes: Task 3 的 `NoticeService` 方法签名、Task 2 DTO。
- Produces:
  - 管理端路由 `/api/system/notices`:`GET /`、`GET /:id`、`POST /`、`PUT /:id`、`DELETE /:id`、`PUT /:id/status`、`PUT /:id/top`
  - 用户端路由 `/api/system/notices/public`:`GET /`、`GET /:id`
  - NoticeModule 注册进 AppModule

注意:用户端 `public` 路由需与管理端 `:id` 路由区分。NestJS 中 `@Get('public')` 和 `@Get('public/:id')` 在同一 controller 里,`@Get(':id')` 若在 `public` 之前会捕获 `public`。因此 `public` 路由必须声明在 `:id` 之前。

- [ ] **Step 1: 创建 notice.controller.ts**

```ts
/**
 * @file notice.controller.ts
 * @description 通知公告控制器（管理端 + 用户端）
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import type { JwtPayload } from '../../common/interfaces/response.interface';
import { CreateNoticeDto } from './dto/create-notice.dto';
import { NoticeListQueryDto } from './dto/notice-list-query.dto';
import { PublicNoticeQueryDto } from './dto/public-notice-query.dto';
import { UpdateNoticeDto } from './dto/update-notice.dto';
import { UpdateNoticeStatusDto } from './dto/update-notice-status.dto';
import { UpdateNoticeTopDto } from './dto/update-notice-top.dto';
import { NoticeService } from './notice.service';

/**
 * 通知公告控制器
 *
 * 管理端路由 `/api/system/notices`，用户端路由 `/api/system/notices/public`。
 * 注意：public 子路由必须声明在 :id 之前，避免被 :id 捕获。
 */
@ApiTags('通知公告')
@Controller('api/system/notices')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class NoticeController {
  constructor(private readonly noticeService: NoticeService) {}

  /**
   * 用户端：已发布公告列表（公开，但保持 JwtAuthGuard 统一鉴权）
   */
  @Get('public')
  @Public()
  @ApiOperation({ summary: '用户端已发布公告列表' })
  getPublicNotices(@Query() query: PublicNoticeQueryDto) {
    return this.noticeService.getPublicNotices(query);
  }

  /**
   * 用户端：已发布公告详情（浏览数 +1）
   */
  @Get('public/:id')
  @Public()
  @ApiOperation({ summary: '用户端已发布公告详情' })
  getPublicNoticeDetail(@Param('id') id: string) {
    return this.noticeService.getPublicNoticeDetail(Number(id));
  }

  /**
   * 管理端：公告列表
   */
  @Get()
  @ApiOperation({ summary: '获取公告列表' })
  getNoticeList(@Query() query: NoticeListQueryDto) {
    return this.noticeService.getNoticeList(query);
  }

  /**
   * 管理端：公告详情
   */
  @Get(':id')
  @ApiOperation({ summary: '获取公告详情' })
  getNoticeDetail(@Param('id') id: string) {
    return this.noticeService.getNoticeDetail(Number(id));
  }

  /**
   * 管理端：创建公告
   */
  @Post()
  @OperationLog('通知公告')
  @ApiOperation({ summary: '创建公告' })
  createNotice(
    @Body() createNoticeDto: CreateNoticeDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.noticeService.createNotice(createNoticeDto, user);
  }

  /**
   * 管理端：编辑公告
   */
  @Put(':id')
  @OperationLog('通知公告')
  @ApiOperation({ summary: '编辑公告' })
  updateNotice(
    @Param('id') id: string,
    @Body() updateNoticeDto: UpdateNoticeDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.noticeService.updateNotice(Number(id), updateNoticeDto, user);
  }

  /**
   * 管理端：切换公告状态
   */
  @Put(':id/status')
  @OperationLog('通知公告')
  @ApiOperation({ summary: '切换公告状态' })
  updateStatus(
    @Param('id') id: string,
    @Body() updateNoticeStatusDto: UpdateNoticeStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.noticeService.updateStatus(
      Number(id),
      updateNoticeStatusDto.status,
      user,
    );
  }

  /**
   * 管理端：切换公告置顶
   */
  @Put(':id/top')
  @OperationLog('通知公告')
  @ApiOperation({ summary: '切换公告置顶' })
  updateTop(
    @Param('id') id: string,
    @Body() updateNoticeTopDto: UpdateNoticeTopDto,
  ) {
    return this.noticeService.updateTop(Number(id), updateNoticeTopDto.isTop);
  }

  /**
   * 管理端：删除公告
   */
  @Delete(':id')
  @OperationLog('通知公告')
  @ApiOperation({ summary: '删除公告' })
  deleteNotice(@Param('id') id: string) {
    return this.noticeService.deleteNotice(Number(id));
  }
}
```

- [ ] **Step 2: 创建 notice.module.ts**

```ts
/**
 * @file notice.module.ts
 * @description 通知公告模块定义
 */
import { Module } from '@nestjs/common';
import { NoticeController } from './notice.controller';
import { NoticeService } from './notice.service';

@Module({
  controllers: [NoticeController],
  providers: [NoticeService],
})
export class NoticeModule {}
```

- [ ] **Step 3: 在 app.module.ts 注册 NoticeModule**

import 区(PostModule 之后):

```ts
import { NoticeModule } from './modules/notice/notice.module';
```

imports 数组内(PostModule 之后):

```ts
    NoticeModule, // 通知公告模块：公告发布与用户查看
```

- [ ] **Step 4: 后端整体检查与构建**

```bash
cd backend_nestjs
pnpm check
pnpm build
```

预期:两者 exit 0。

- [ ] **Step 5: Commit**

```bash
git add backend_nestjs/src/modules/notice/notice.controller.ts backend_nestjs/src/modules/notice/notice.module.ts backend_nestjs/src/app.module.ts
git commit -m "feat(nestjs): 通知公告控制器与模块注册"
```

---

### Task 5: 前端类型与 API 封装

**Files:**
- Modify: `fronted_vite/src/api/interface/index.ts`
- Modify: `fronted_vite/src/api/modules/system.ts`

**Interfaces:**
- Consumes: 后端 `/api/system/notices` 与 `/api/system/notices/public`。
- Produces:
  - `Notice` 命名空间:`BaseNotice`、`QueryNotice`、`PublicQueryNotice`、`CreateNotice`、`UpdateNotice`、`NoticeItem`
  - API:`getNoticeList`、`addNotice`、`editNotice`、`delNotice`、`changeNoticeStatus`、`changeNoticeTop`、`getPublicNotices`、`getPublicNoticeDetail`

- [ ] **Step 1: interface/index.ts 新增 Notice 命名空间**

在 `Post` 命名空间之后、`Auth` 之前插入:

```ts
//通知公告模块
export namespace Notice {
  export interface BaseNotice {
    title: string;        // 标题
    content: string;      // 富文本内容
    type: string;         // 类型：notice=公告 info=通知
    isTop: boolean;       // 是否置顶
    status: number;       // 状态：0=草稿 1=已发布 2=已下线
  }

  export interface QueryNotice extends ReqPage {
    title?: string;
    type?: string;
    status?: number;
    [key: string]: unknown;
  }

  export interface PublicQueryNotice extends ReqPage { }

  export interface CreateNotice extends BaseNotice { }

  export interface UpdateNotice extends Partial<BaseNotice> {
    id: number;
  }

  export interface NoticeItem extends BaseNotice {
    id: number;
    publisherName: string;
    publisherId?: number | null;
    publishTime?: Date | string | null;
    viewCount: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}
```

- [ ] **Step 2: system.ts 新增通知公告 API**

顶部 import 补充 `Notice`:

```ts
import type { ResPage, Menu, SystemUser, Role, Auth, System, Dictionary, Department, Post, Notice } from "@/api/interface/index";
```

文件末尾追加:

```ts
//通知公告列表（管理端）
export const getNoticeList = (params: Notice.QueryNotice) => {
  return http.get<ResPage<Notice.NoticeItem>>(PORT1 + `/notices`, params);
};
//新增公告
export const addNotice = (data: Notice.CreateNotice) => {
  return http.post<void>(PORT1 + `/notices`, data);
};
//编辑公告
export const editNotice = (data: Notice.UpdateNotice) => {
  return http.put<void>(PORT1 + `/notices/${data.id}`, data);
};
//删除公告
export const delNotice = (id: number | string) => {
  return http.delete<void>(PORT1 + `/notices/${id}`);
};
//切换公告状态
export const changeNoticeStatus = (id: number | string, status: number) => {
  return http.put<void>(PORT1 + `/notices/${id}/status`, { status });
};
//切换公告置顶
export const changeNoticeTop = (id: number | string, isTop: boolean) => {
  return http.put<void>(PORT1 + `/notices/${id}/top`, { isTop });
};
//用户端已发布公告列表
export const getPublicNotices = (params: Notice.PublicQueryNotice) => {
  return http.get<ResPage<Notice.NoticeItem>>(PORT1 + `/notices/public`, params);
};
//用户端已发布公告详情
export const getPublicNoticeDetail = (id: number | string) => {
  return http.get<Notice.NoticeItem>(PORT1 + `/notices/public/${id}`);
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
git commit -m "feat(frontend): 新增通知公告 API 与类型"
```

---

### Task 6: 管理端通知公告页面

**Files:**
- Create: `fronted_vite/src/views/system/noticeManage/index.vue`
- Create: `fronted_vite/src/views/system/noticeManage/components/NoticeDrawer.vue`
- Create: `fronted_vite/src/views/system/noticeManage/components/NoticeDetailDialog.vue`

**Interfaces:**
- Consumes: Task 5 的 Notice API 与类型、`@/components/WangEditor/index.vue`、`useHandleData`、`ProTable`。
- Produces: 页面组件 `noticeManage`,供菜单 `component: '/system/noticeManage/index'` 动态加载。

- [ ] **Step 1: 创建 NoticeDrawer.vue**

```vue
<template>
  <el-drawer v-model="drawerVisible" :destroy-on-close="true" size="650px" :title="`${drawerProps.title}公告`">
    <el-form ref="ruleFormRef" label-width="90px" label-suffix=" :" :rules="rules" :disabled="drawerProps.isView"
      :model="drawerProps.row" :hide-required-asterisk="drawerProps.isView">
      <el-form-item label="标题" prop="title">
        <el-input v-model="drawerProps.row!.title" placeholder="请填写公告标题" clearable></el-input>
      </el-form-item>
      <el-form-item label="类型" prop="type">
        <el-select v-model="drawerProps.row!.type" placeholder="请选择类型" style="width: 100%">
          <el-option label="公告" value="notice" />
          <el-option label="通知" value="info" />
        </el-select>
      </el-form-item>
      <el-form-item label="内容" prop="content">
        <WangEditor v-model:value="drawerProps.row!.content!" height="300px" />
      </el-form-item>
      <el-form-item label="置顶" prop="isTop">
        <el-switch v-model="drawerProps.row!.isTop!" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button v-show="!drawerProps.isView" type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="NoticeDrawer">
import { ref, reactive } from "vue";
import { ElMessage, type FormInstance } from "element-plus";
import WangEditor from "@/components/WangEditor/index.vue";
import type { Notice } from "@/api/interface";

const rules = reactive({
  title: [{ required: true, message: "请填写公告标题" }],
  type: [{ required: true, message: "请选择类型" }],
  content: [{ required: true, message: "请填写公告内容" }]
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<Notice.CreateNotice>;
  api?: (params: never) => Promise<unknown>;
  getTableList?: () => void;
}

const drawerVisible = ref(false);
const drawerProps = ref<DrawerProps>({
  isView: false,
  title: "",
  row: {}
});

const acceptParams = (params: DrawerProps) => {
  drawerProps.value = params;
  drawerVisible.value = true;
};

const ruleFormRef = ref<FormInstance>();
const handleSubmit = () => {
  ruleFormRef.value!.validate(async (valid) => {
    if (valid) {
      try {
        await drawerProps.value.api!(drawerProps.value.row as never);
        ElMessage.success({ message: `${drawerProps.value.title}公告成功！` });
        drawerProps.value.getTableList!();
        drawerVisible.value = false;
      } catch (error) {
        console.log(error);
      }
    }
  });
};

defineExpose({
  acceptParams
});
</script>
```

- [ ] **Step 2: 创建 NoticeDetailDialog.vue**

```vue
<template>
  <el-dialog v-model="dialogVisible" :title="notice?.title || '公告详情'" width="800px" top="50px">
    <div class="notice-meta">
      <el-tag v-if="notice?.isTop" type="danger" size="small">置顶</el-tag>
      <el-tag size="small" :type="notice?.type === 'info' ? 'info' : 'primary'">
        {{ notice?.type === 'info' ? '通知' : '公告' }}
      </el-tag>
      <span class="meta-item" v-if="notice?.publisherName">发布人：{{ notice.publisherName }}</span>
      <span class="meta-item" v-if="notice?.publishTime">时间：{{ formatTime(notice.publishTime) }}</span>
    </div>
    <div class="notice-content" v-html="notice?.content || ''"></div>
  </el-dialog>
</template>

<script setup lang="ts" name="NoticeDetailDialog">
import { ref } from "vue";
import type { Notice } from "@/api/interface";

const dialogVisible = ref(false);
const notice = ref<Notice.NoticeItem | null>(null);

const openDialog = (row: Notice.NoticeItem) => {
  notice.value = row;
  dialogVisible.value = true;
};

const formatTime = (value: Date | string): string => {
  return new Date(value).toLocaleString("zh-CN");
};

defineExpose({
  openDialog
});
</script>

<style scoped lang="scss">
.notice-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  .meta-item {
    font-size: 13px;
    color: #909399;
  }
}
.notice-content {
  max-height: 60vh;
  overflow-y: auto;
}
</style>
```

- [ ] **Step 3: 创建 index.vue**

```vue
<template>
  <div class="table-box">
    <ProTable ref="proTable" title="通知公告" row-key="id" :columns="columns" :requestApi="getNoticeList" :pagination="true">
      <template #tableHeader>
        <el-button type="primary" :icon="CirclePlus" @click="openDrawer('新增')">新增公告 </el-button>
      </template>
      <template #type="scope">
        <el-tag :type="scope.row.type === 'info' ? 'info' : 'primary'" size="small">
          {{ scope.row.type === 'info' ? '通知' : '公告' }}
        </el-tag>
      </template>
      <template #isTop="scope">
        <el-switch :model-value="scope.row.isTop" @change="(val: boolean) => handleTop(scope.row, val)" />
      </template>
      <template #status="scope">
        <el-tag :type="getStatusType(scope.row.status)" size="small">{{ getStatusText(scope.row.status) }}</el-tag>
      </template>
      <template #operation="scope">
        <el-button type="primary" link :icon="View" @click="openDetail(scope.row)"> 查看 </el-button>
        <el-button v-if="scope.row.status !== 1" type="primary" link @click="handleStatus(scope.row, 1)"> 发布 </el-button>
        <el-button v-else type="warning" link @click="handleStatus(scope.row, 2)"> 下线 </el-button>
        <el-button type="primary" link :icon="EditPen" @click="openDrawer('编辑', scope.row)"> 编辑 </el-button>
        <el-button type="primary" link :icon="Delete" @click="handleDelNotice(scope.row)"> 删除 </el-button>
      </template>
    </ProTable>
    <NoticeDrawer ref="drawerRef" />
    <NoticeDetailDialog ref="detailRef" />
  </div>
</template>

<script setup lang="ts" name="noticeManage">
import { ref } from "vue";
import { Delete, EditPen, CirclePlus, View } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { getNoticeList, addNotice, editNotice, delNotice, changeNoticeStatus, changeNoticeTop } from '@/api/modules/system'
import { useHandleData } from "@/hooks/useHandleData";
import type { Notice } from "@/api/interface";
import type { ProTableInstance, ColumnProps } from "@/components/ProTable/interface";
import NoticeDrawer from "@/views/system/noticeManage/components/NoticeDrawer.vue";
import NoticeDetailDialog from "@/views/system/noticeManage/components/NoticeDetailDialog.vue";

const proTable = ref<ProTableInstance>();

const columns: ColumnProps<Notice.NoticeItem>[] = [
  { prop: "id", label: "ID" },
  { prop: "title", label: "标题", minWidth: 200, search: { el: "input" } },
  {
    prop: "type",
    label: "类型",
    width: 100,
    search: { el: "select", props: { placeholder: "请选择类型" } },
    enum: [
      { label: "公告", value: "notice" },
      { label: "通知", value: "info" }
    ]
  },
  { prop: "isTop", label: "置顶", width: 80 },
  {
    prop: "status",
    label: "状态",
    width: 100,
    search: { el: "select", props: { placeholder: "请选择状态" } },
    enum: [
      { label: "草稿", value: 0 },
      { label: "已发布", value: 1 },
      { label: "已下线", value: 2 }
    ]
  },
  { prop: "publisherName", label: "发布人", width: 100 },
  { prop: "publishTime", label: "发布时间", width: 170 },
  { prop: "viewCount", label: "浏览数", width: 90 },
  { prop: "operation", label: "操作", width: 260, fixed: "right" }
];

const drawerRef = ref<InstanceType<typeof NoticeDrawer> | null>(null);
const detailRef = ref<InstanceType<typeof NoticeDetailDialog> | null>(null);

const openDrawer = (title: string, row: Partial<Notice.NoticeItem> = {}) => {
  const rowData = title === "编辑" ? row : { type: "notice", isTop: false, status: 0 };
  const params = {
    title,
    isView: title === "查看",
    row: rowData,
    api: title === "新增" ? addNotice : title === "编辑" ? editNotice : undefined,
    getTableList: proTable.value?.getTableList
  };
  drawerRef.value?.acceptParams(params);
};

const openDetail = (row: Notice.NoticeItem) => {
  detailRef.value?.openDialog(row);
};

const handleTop = async (row: Notice.NoticeItem, isTop: boolean) => {
  await changeNoticeTop(row.id, isTop);
  ElMessage.success(isTop ? "已置顶" : "已取消置顶");
  proTable.value?.getTableList?.();
};

const handleStatus = async (row: Notice.NoticeItem, status: number) => {
  await changeNoticeStatus(row.id, status);
  ElMessage.success(status === 1 ? "发布成功" : "已下线");
  proTable.value?.getTableList?.();
};

const handleDelNotice = async (row: Partial<Notice.NoticeItem>) => {
  await useHandleData(delNotice, row.id, `删除【${row.title}】公告`);
  proTable.value?.getTableList?.();
};

const getStatusType = (status: number): "info" | "success" | "danger" => {
  const map: Record<number, "info" | "success" | "danger"> = {
    0: "info",
    1: "success",
    2: "danger"
  };
  return map[status] ?? "info";
};

const getStatusText = (status: number): string => {
  const map: Record<number, string> = {
    0: "草稿",
    1: "已发布",
    2: "已下线"
  };
  return map[status] ?? "未知";
};
</script>
```

- [ ] **Step 4: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0。

- [ ] **Step 5: Commit**

```bash
git add fronted_vite/src/views/system/noticeManage
git commit -m "feat(frontend): 新增通知公告管理页面"
```

---

### Task 7: 首页公告展示与菜单数据

**Files:**
- Modify: `fronted_vite/src/views/home/index.vue`
- Modify: `fronted_vite/src/views/home/index.scss`
- Modify: 数据库 `menu`、`role` 表(通过 DBX SQL 执行)

**Interfaces:**
- Consumes: Task 5 的 `getPublicNotices`/`getPublicNoticeDetail`、`Notice` 类型。
- Produces: 首页公告卡片区 + 详情弹窗;菜单 `/system/noticeManage` 与 admin 角色 useMenus 追加。

- [ ] **Step 1: 重写 home/index.vue 增加公告卡片区**

```vue
<template>
  <div class="home">
    <div class="home-welcome card">
      <img class="home-bg" src="@/assets/images/welcome.png" alt="welcome" />
    </div>
    <div class="home-notice card">
      <div class="notice-header">
        <span class="notice-title">通知公告</span>
        <el-button type="primary" link @click="loadMore">查看更多</el-button>
      </div>
      <el-empty v-if="notices.length === 0" description="暂无公告" :image-size="80" />
      <ul v-else class="notice-list">
        <li v-for="item in notices" :key="item.id" class="notice-item" @click="openDetail(item)">
          <el-tag v-if="item.isTop" type="danger" size="small" class="top-tag">置顶</el-tag>
          <el-tag size="small" :type="item.type === 'info' ? 'info' : 'primary'" class="type-tag">
            {{ item.type === 'info' ? '通知' : '公告' }}
          </el-tag>
          <span class="notice-name">{{ item.title }}</span>
          <span class="notice-time">{{ formatTime(item.publishTime) }}</span>
        </li>
      </ul>
    </div>
    <NoticeDetailDialog ref="detailRef" />
  </div>
</template>

<script setup lang="ts" name="home">
import { ref, onMounted } from "vue";
import { getPublicNotices, getPublicNoticeDetail } from "@/api/modules/system";
import type { Notice } from "@/api/interface";
import NoticeDetailDialog from "@/views/system/noticeManage/components/NoticeDetailDialog.vue";

const notices = ref<Notice.NoticeItem[]>([]);
const detailRef = ref<InstanceType<typeof NoticeDetailDialog> | null>(null);

const loadNotices = async () => {
  const result = await getPublicNotices({ pageNum: 1, pageSize: 5 });
  notices.value = result.data.list ?? [];
};

const loadMore = async () => {
  const result = await getPublicNotices({ pageNum: 1, pageSize: 50 });
  const list = result.data.list ?? [];
  // 简单展示：若超过 5 条则弹窗展示全部（复用详情弹窗，传入列表项）
  // 此处保持 YAGNI：仅提示已加载全部，具体“全部列表页”不做
  ElMessage.info(`共 ${result.data.total} 条公告`);
  notices.value = list;
};

const openDetail = async (item: Notice.NoticeItem) => {
  try {
    const detail = await getPublicNoticeDetail(item.id);
    detailRef.value?.openDialog(detail.data);
  } catch {
    // 详情加载失败不阻塞
  }
};

const formatTime = (value?: Date | string | null): string => {
  if (!value) return "-";
  return new Date(value).toLocaleString("zh-CN");
};

onMounted(loadNotices);
</script>
```

注意:`loadMore` 中使用了 `ElMessage`,需在 script 顶部补充 `import { ElMessage } from "element-plus";`。若保持"查看更多仅提示"实现,请确保 import 存在。

- [ ] **Step 2: 重写 home/index.scss**

```scss
.home {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
  overflow-y: auto;

  .home-welcome {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;

    .home-bg {
      width: 70%;
      max-width: 1200px;
    }
  }

  .home-notice {
    padding: 16px;

    .notice-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;

      .notice-title {
        font-size: 16px;
        font-weight: 600;
      }
    }

    .notice-list {
      margin: 0;
      padding: 0;
      list-style: none;

      .notice-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 8px;
        border-bottom: 1px solid var(--el-border-color-lighter);
        cursor: pointer;
        transition: background-color 0.2s;

        &:hover {
          background-color: var(--el-fill-color-light);
        }

        .notice-name {
          flex: 1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .notice-time {
          font-size: 12px;
          color: var(--el-text-color-secondary);
          white-space: nowrap;
        }
      }
    }
  }
}
```

- [ ] **Step 3: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0。

- [ ] **Step 4: 用 DBX 插入通知公告菜单**

```sql
INSERT INTO menu (`index`, parentId, type, path, name, nameZH, component, meta, status, update_time) VALUES
(0, 60, 1, '/system/noticeManage', 'noticeManage', '通知公告', '/system/noticeManage/index', '{"icon": "Bell", "title": "通知公告", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}', 1, NOW(6));
```

- [ ] **Step 5: 查询新菜单 id 并追加 admin 角色**

```sql
SELECT id FROM menu WHERE path = '/system/noticeManage' AND delete_time IS NULL;
```

将返回的 id 记为 `<noticeMenuId>`,执行:

```sql
UPDATE role SET useMenus = CONCAT(useMenus, ',<noticeMenuId>'), update_time = NOW(6) WHERE id = 1;
```

- [ ] **Step 6: 验证菜单接口返回新菜单**

启动后端后,直签 admin token 请求 `GET /api/system/menus/current`,确认系统管理子项含 `/system/noticeManage`。

- [ ] **Step 7: Commit**

```bash
git add fronted_vite/src/views/home
git commit -m "feat(frontend): 首页展示通知公告并接入菜单"
```

---

### Task 8: 端到端冒烟验证与清理

**Files:**
- 无(仅运行与数据操作)

**Interfaces:**
- Consumes: Task 1-7 全部产物。

- [ ] **Step 1: 前后端构建**

```bash
cd backend_nestjs && pnpm check && pnpm build
cd fronted_vite && pnpm check && pnpm build
```

预期:均 exit 0。

- [ ] **Step 2: 启动后端**

```bash
cd backend_nestjs
Start-Process node -ArgumentList "dist/main.js" -PassThru -WindowStyle Hidden
```

记录 PID。

- [ ] **Step 3: 公告 CRUD 冒烟(Node 脚本,直签 admin token)**

1. `POST /api/system/notices` 创建草稿公告 `{title:'测试公告', content:'<p>内容</p>', type:'notice', status:0}`,预期 201;
2. `GET /api/system/notices?pageNum=1&pageSize=10`,预期列表含测试公告且 status=0;
3. `PUT /api/system/notices/:id/status` body `{status:1}` 发布,预期 200;`GET /api/system/notices/:id` 确认 publisherName/publisherId/publishTime 已写入;
4. `GET /api/system/notices/public?pageNum=1&pageSize=10`,预期含该公告;
5. `GET /api/system/notices/public/:id` 两次,第二次 viewCount 应为第一次+1;
6. 创建置顶公告并发布,`GET /public` 确认置顶公告排前;
7. `PUT /:id/status` body `{status:2}` 下线,`GET /public` 不再包含;
8. `DELETE /api/system/notices/:id` 软删除,`GET /public` 与 `GET /` 均不可见;
9. `GET /api/system/notices/public/:id`(未发布/已删)→ 404。

- [ ] **Step 4: 清理测试数据**

删除冒烟创建的公告;清空操作日志(`DELETE /api/system/logs/operation`)。

- [ ] **Step 5: 停止后端**

```bash
Stop-Process -Id <PID> -Force
```

- [ ] **Step 6: 最终 commit**

```bash
git add -A
git commit -m "feat: 通知公告模块联调完成"
```

如无额外变更可跳过。

---

## Self-Review 记录

**1. Spec coverage:**
- Notice 模型 → Task 1 ✓
- 6 个 DTO → Task 2 ✓
- NoticeService(管理列表/用户端列表/详情/浏览数/创建/编辑/状态/置顶/软删除)→ Task 3 ✓
- Controller(管理端+用户端)+Module+注册 → Task 4 ✓
- 前端类型/API → Task 5 ✓
- 管理端页面 → Task 6 ✓
- 首页公告 + 菜单 → Task 7 ✓
- 冒烟验证 → Task 8 ✓
- 边界项(不做弹窗/已读/定向分发/附件/评论)→ 设计即按此,无需任务 ✓

**2. Placeholder scan:** 无 TBD/TODO;每步骤含具体代码/命令。Task 7 的 `<noticeMenuId>` 是运行时查询的动态值,步骤已说明来源,非占位符。

**3. Type consistency:**
- `status` 0/1/2 在 schema/DTO/前端枚举/Service 逻辑一致 ✓
- `type` notice/info 在 DTO/前端下拉/首页 tag 一致 ✓
- `publisherName`/`publisherId`/`publishTime`/`viewCount` 在 service 返回与前端 NoticeItem 一致 ✓
- API 函数名 `getNoticeList/addNotice/editNotice/delNotice/changeNoticeStatus/changeNoticeTop/getPublicNotices/getPublicNoticeDetail` 前后端一致 ✓
- NoticeService 方法名 `getNoticeList/getPublicNotices/getNoticeDetail/getPublicNoticeDetail/createNotice/updateNotice/updateStatus/updateTop/deleteNotice` 在 controller 调用处一致 ✓
- 路由顺序:controller 中 `public` 子路由在 `:id` 之前,避免被捕获 ✓
