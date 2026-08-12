# 岗位管理 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增岗位管理模块(Post CRUD + 软删除),用户关联单岗位 `postId`,前端提供岗位管理页面并在用户管理联动岗位选择与展示。

**Architecture:** 后端新建独立 `src/modules/post/` 模块(复用 department 模块模式:DTO/Controller/Service/Module 边界),`prisma` 新增 `Post` 模型与 `User.postId`(无外键约束,应用层校验引用)。前端新增 `Post` API 与类型、`views/system/postManage/` 页面,并改造 `userManage`(岗位列 + 表单岗位下拉)。写操作经 `@OperationLog('岗位管理')` 记录操作日志。

**Tech Stack:** NestJS 11 + Prisma 7(MySQL)+ class-validator + Jest;Vue 3 + Element Plus + ProTable。

## Global Constraints

- 统一使用 `pnpm`,禁止 `npm`/`yarn`。
- 后端验证:`cd backend_nestjs && pnpm check`(tsc 0 errors)、`pnpm build`;schema 变更后 `pnpm prisma:push` + `pnpm prisma:generate`。
- 前端验证:`cd fronted_vite && pnpm check`(tsc 0 errors)、`pnpm build`。
- 单元测试命令:`pnpm test -- <spec 相对路径>`(如 `pnpm test -- src/modules/post/post.service.spec.ts`),工作目录 `backend_nestjs`。
- 软删除:查询必须带 `deleteTime: null` 过滤,删除用 `updateMany` 置 `deleteTime`。
- 所有 JSON 接口统一返回 `{ code, message, data }`;分页返回 `{ list, total, pageNum, pageSize }`。
- 前端 API 类型与后端 DTO/返回值必须同步更新。
- Controller 只处理路由/参数/认证/Swagger;业务逻辑放 Service。
- 写操作加 `@OperationLog('岗位管理')`(import 自 `../../common/decorators/operation-log.decorator`)。
- `prisma/schema.prisma` 是唯一 schema 来源;生成客户端在 `src/generated/prisma/`(gitignore)。
- 提交信息遵循 `<type>(<scope>): <subject>`,scope 用 `nestjs` / `frontend` / `docs`。
- 中文 JSDoc/注释说明业务语义。

---

### Task 1: Prisma 新增 Post 模型与 User.postId

**Files:**
- Modify: `backend_nestjs/prisma/schema.prisma`

**Interfaces:**
- Consumes: 现有 `User` 模型、`@map`/`@@map` 约定。
- Produces: `Post` 模型(表 `post`)、`User.postId` 字段。后续所有任务依赖 Prisma 客户端包含这两个类型。

- [ ] **Step 1: 在 schema.prisma 中 User 模型添加 postId 字段**

在 `User` 模型的 `departmentId` 行之后追加:

```prisma
  departmentId Int?      @map("department_id")
  postId       Int?      @map("post_id")
```

- [ ] **Step 2: 在 schema.prisma 末尾追加 Post 模型**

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

- [ ] **Step 3: 推送 schema 并重新生成客户端**

```bash
cd backend_nestjs
pnpm prisma:push
pnpm prisma:generate
```

预期:两条命令均 exit 0,输出显示 database in sync 与 Generated Prisma Client。

- [ ] **Step 4: 验证表已创建**

用 DBX 执行:`SELECT COUNT(*) FROM post;`(表空,返回 0 行即存在)。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0(仅历史 warning,无 error)。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/prisma/schema.prisma
git commit -m "feat(nestjs): 新增 Post 模型与 User.postId 字段"
```

---

### Task 2: 岗位 DTO

**Files:**
- Create: `backend_nestjs/src/modules/post/dto/create-post.dto.ts`
- Create: `backend_nestjs/src/modules/post/dto/update-post.dto.ts`
- Create: `backend_nestjs/src/modules/post/dto/post-list-query.dto.ts`

**Interfaces:**
- Consumes: 无(纯类型定义)。
- Produces:
  - `CreatePostDto`:`name: string`、`code: string`、`sort?: number = 0`、`status?: boolean = true`、`remark?: string`
  - `UpdatePostDto = PartialType(CreatePostDto)`
  - `PostListQueryDto`:`pageNum?: number = 1`、`pageSize?: number = 10`、`name?: string`、`code?: string`、`status?: boolean`
  - Task 3 的 PostService 方法接收这些 DTO。

- [ ] **Step 1: 创建 create-post.dto.ts**

```ts
/**
 * @file create-post.dto.ts
 * @description 创建岗位 DTO
 */
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 创建岗位参数
 */
export class CreatePostDto {
  @ApiProperty({ description: '岗位名称' })
  @IsString()
  @IsNotEmpty({ message: '岗位名称不能为空' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ description: '岗位编码' })
  @IsString()
  @IsNotEmpty({ message: '岗位编码不能为空' })
  @MaxLength(100)
  code: string;

  @ApiPropertyOptional({ description: '排序值', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number = 0;

  @ApiPropertyOptional({ description: '状态', default: true })
  @IsOptional()
  @IsBoolean()
  status?: boolean = true;

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark?: string;
}
```

- [ ] **Step 2: 创建 update-post.dto.ts**

```ts
/**
 * @file update-post.dto.ts
 * @description 编辑岗位 DTO
 */
import { PartialType } from '@nestjs/swagger';
import { CreatePostDto } from './create-post.dto';

/**
 * 编辑岗位参数
 */
export class UpdatePostDto extends PartialType(CreatePostDto) {}
```

- [ ] **Step 3: 创建 post-list-query.dto.ts**

```ts
/**
 * @file post-list-query.dto.ts
 * @description 岗位列表查询 DTO
 */
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 岗位列表查询参数
 */
export class PostListQueryDto {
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

  @ApiPropertyOptional({ description: '岗位名称' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: '岗位编码' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional({ description: '岗位状态' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  status?: boolean;
}
```

- [ ] **Step 4: 类型检查**

```bash
cd backend_nestjs
pnpm type-check
```

预期:exit 0。

- [ ] **Step 5: Commit**

```bash
git add backend_nestjs/src/modules/post/dto
git commit -m "feat(nestjs): 新增岗位 DTO"
```

---

### Task 3: PostService 业务逻辑(含 TDD 单测)

**Files:**
- Create: `backend_nestjs/src/modules/post/post.service.ts`
- Create: `backend_nestjs/src/modules/post/post.service.spec.ts`

**Interfaces:**
- Consumes: `PrismaService`(全局注入,`this.prisma.post`/`this.prisma.user`)、Task 2 的三个 DTO。
- Produces:
  - `getPostList(query: PostListQueryDto): Promise<{ code; message; data: { list; total; pageNum; pageSize } }>`
  - `getPostDetail(id: number): Promise<{ code; message; data }>`(不存在抛 `NotFoundException`)
  - `createPost(dto: CreatePostDto): Promise<{ code: 201; message; data: null }>`(code 唯一校验,冲突抛 `BadRequestException('岗位编码已存在')`)
  - `updatePost(id: number, dto: UpdatePostDto): Promise<{ code: 200; message; data: null }>`(code 唯一校验排除自身)
  - `deletePost(id: number): Promise<{ code: 200; message; data: null }>`(有未删除用户引用时抛 `BadRequestException('该岗位下存在用户，不能删除')`)

- [ ] **Step 1: 先写失败的单测 post.service.spec.ts**

```ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { PostService } from './post.service';

const createPrisma = () => ({
  post: {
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

describe('PostService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: PostService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new PostService(prisma as unknown as PrismaService);
  });

  it('returns paginated posts filtered by name and status', async () => {
    prisma.post.findMany.mockResolvedValue([
      { id: 1, name: '工程师', code: 'engineer', sort: 1, status: true },
    ]);
    prisma.post.count.mockResolvedValue(1);

    const result = await service.getPostList({
      pageNum: 1,
      pageSize: 10,
      name: '工程',
      status: true,
    });

    expect(result.data.list).toEqual([
      expect.objectContaining({ id: 1, name: '工程师', code: 'engineer' }),
    ]);
    expect(result.data.total).toBe(1);
    expect(prisma.post.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          name: { contains: '工程' },
          status: true,
        }),
      }),
    );
  });

  it('throws NotFoundException when post does not exist', async () => {
    prisma.post.findFirst.mockResolvedValue(null);

    await expect(service.getPostDetail(99)).rejects.toThrow(NotFoundException);
  });

  it('rejects creating a post with a duplicate code', async () => {
    prisma.post.findFirst.mockResolvedValueOnce({ id: 2, code: 'engineer' });

    await expect(
      service.createPost({ name: '工程师', code: 'engineer' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.post.create).not.toHaveBeenCalled();
  });

  it('creates a post when code is unique', async () => {
    prisma.post.findFirst.mockResolvedValueOnce(null);
    prisma.post.create.mockResolvedValue({ id: 1 });

    await service.createPost({ name: '工程师', code: 'engineer', sort: 1 });

    expect(prisma.post.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: '工程师',
          code: 'engineer',
          sort: 1,
        }),
      }),
    );
  });

  it('rejects deleting a post that still has active users', async () => {
    prisma.post.findFirst.mockResolvedValueOnce({ id: 1, name: '工程师' });
    prisma.user.findFirst.mockResolvedValueOnce({ id: 1, postId: 1 });

    await expect(service.deletePost(1)).rejects.toThrow(BadRequestException);
    expect(prisma.post.updateMany).not.toHaveBeenCalled();
  });

  it('soft-deletes a post when no active users reference it', async () => {
    prisma.post.findFirst.mockResolvedValueOnce({ id: 1, name: '工程师' });
    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.post.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deletePost(1);

    expect(result.code).toBe(200);
    expect(prisma.post.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd backend_nestjs
pnpm test -- src/modules/post/post.service.spec.ts
```

预期:FAIL,报 `Cannot find module './post.service'` 或 `PostService` 未定义。

- [ ] **Step 3: 实现 post.service.ts**

```ts
/**
 * @file post.service.ts
 * @description 岗位服务 - 处理岗位管理业务逻辑
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 */

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { CreatePostDto } from './dto/create-post.dto';
import { PostListQueryDto } from './dto/post-list-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';

/**
 * 岗位服务
 */
@Injectable()
export class PostService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分页查询岗位列表
   */
  async getPostList(query: PostListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.PostWhereInput = { deleteTime: null };

    if (filters.name) {
      where.name = { contains: filters.name };
    }
    if (filters.code) {
      where.code = { contains: filters.code };
    }
    if (filters.status !== undefined) {
      where.status = filters.status;
    }

    const [list, total] = await Promise.all([
      this.prisma.post.findMany({
        where,
        orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.post.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 获取岗位详情
   */
  async getPostDetail(id: number) {
    const post = await this.prisma.post.findFirst({
      where: { id, deleteTime: null },
    });

    if (!post) {
      throw new NotFoundException('岗位不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: post,
    };
  }

  /**
   * 创建岗位
   */
  async createPost(createPostDto: CreatePostDto) {
    await this.assertCodeAvailable(createPostDto.code);

    await this.prisma.post.create({
      data: {
        name: createPostDto.name,
        code: createPostDto.code,
        sort: createPostDto.sort ?? 0,
        status: createPostDto.status ?? true,
        remark: createPostDto.remark ?? null,
      },
    });

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑岗位
   */
  async updatePost(id: number, updatePostDto: UpdatePostDto) {
    const post = await this.prisma.post.findFirst({
      where: { id, deleteTime: null },
    });

    if (!post) {
      throw new NotFoundException('岗位不存在');
    }

    if (
      updatePostDto.code !== undefined &&
      updatePostDto.code !== post.code
    ) {
      await this.assertCodeAvailable(updatePostDto.code, id);
    }

    const updateData: Prisma.PostUpdateManyMutationInput = {};
    if (updatePostDto.name !== undefined) updateData.name = updatePostDto.name;
    if (updatePostDto.code !== undefined) updateData.code = updatePostDto.code;
    if (updatePostDto.sort !== undefined) updateData.sort = updatePostDto.sort;
    if (updatePostDto.status !== undefined)
      updateData.status = updatePostDto.status;
    if (updatePostDto.remark !== undefined)
      updateData.remark = updatePostDto.remark || null;

    const result = await this.prisma.post.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新岗位失败');
    }

    return {
      code: 200,
      message: '岗位更新成功',
      data: null,
    };
  }

  /**
   * 删除岗位（软删除）
   */
  async deletePost(id: number) {
    const post = await this.prisma.post.findFirst({
      where: { id, deleteTime: null },
    });

    if (!post) {
      throw new BadRequestException('该岗位不存在');
    }

    // 校验岗位下是否存在未删除的用户引用
    const referencedUser = await this.prisma.user.findFirst({
      where: { postId: id, deleteTime: null },
    });
    if (referencedUser) {
      throw new BadRequestException('该岗位下存在用户，不能删除');
    }

    const result = await this.prisma.post.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除岗位失败');
    }

    return {
      code: 200,
      message: '岗位删除成功',
      data: null,
    };
  }

  /**
   * 校验岗位编码是否唯一
   */
  private async assertCodeAvailable(code: string, excludeId?: number) {
    const existing = await this.prisma.post.findFirst({
      where: { code, deleteTime: null },
    });

    if (existing && existing.id !== excludeId) {
      throw new BadRequestException('岗位编码已存在');
    }
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
cd backend_nestjs
pnpm test -- src/modules/post/post.service.spec.ts
```

预期:PASS,6 个用例全过。

- [ ] **Step 5: Commit**

```bash
git add backend_nestjs/src/modules/post/post.service.ts backend_nestjs/src/modules/post/post.service.spec.ts
git commit -m "feat(nestjs): 岗位服务业务逻辑与单元测试"
```

---

### Task 4: PostController、PostModule 与注册

**Files:**
- Create: `backend_nestjs/src/modules/post/post.controller.ts`
- Create: `backend_nestjs/src/modules/post/post.module.ts`
- Modify: `backend_nestjs/src/app.module.ts`

**Interfaces:**
- Consumes: Task 3 的 `PostService` 方法签名、Task 2 的 DTO。
- Produces: 路由 `/api/system/posts`(`GET /`、`GET /:id`、`POST /`、`PUT /:id`、`DELETE /:id`);PostModule 注册进 AppModule。

- [ ] **Step 1: 创建 post.controller.ts**

```ts
/**
 * @file post.controller.ts
 * @description 岗位控制器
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
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { CreatePostDto } from './dto/create-post.dto';
import { PostListQueryDto } from './dto/post-list-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostService } from './post.service';

/**
 * 岗位控制器
 */
@ApiTags('岗位')
@Controller('api/system/posts')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PostController {
  constructor(private readonly postService: PostService) {}

  @Get()
  @ApiOperation({ summary: '获取岗位列表' })
  getPostList(@Query() query: PostListQueryDto) {
    return this.postService.getPostList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取岗位详情' })
  getPostDetail(@Param('id') id: string) {
    return this.postService.getPostDetail(Number(id));
  }

  @Post()
  @OperationLog('岗位管理')
  @ApiOperation({ summary: '创建岗位' })
  createPost(@Body() createPostDto: CreatePostDto) {
    return this.postService.createPost(createPostDto);
  }

  @Put(':id')
  @OperationLog('岗位管理')
  @ApiOperation({ summary: '编辑岗位' })
  updatePost(@Param('id') id: string, @Body() updatePostDto: UpdatePostDto) {
    return this.postService.updatePost(Number(id), updatePostDto);
  }

  @Delete(':id')
  @OperationLog('岗位管理')
  @ApiOperation({ summary: '删除岗位' })
  deletePost(@Param('id') id: string) {
    return this.postService.deletePost(Number(id));
  }
}
```

- [ ] **Step 2: 创建 post.module.ts**

```ts
/**
 * @file post.module.ts
 * @description 岗位模块定义
 */
import { Module } from '@nestjs/common';
import { PostController } from './post.controller';
import { PostService } from './post.service';

@Module({
  controllers: [PostController],
  providers: [PostService],
})
export class PostModule {}
```

- [ ] **Step 3: 在 app.module.ts 注册 PostModule**

在 `import` 区(DepartmentModule 附近)增加:

```ts
import { PostModule } from './modules/post/post.module';
```

在 `imports` 数组内(`DepartmentModule` 之后)增加:

```ts
    PostModule, // 岗位模块：岗位管理
```

- [ ] **Step 4: 后端整体检查与构建**

```bash
cd backend_nestjs
pnpm check
pnpm build
```

预期:两者均 exit 0(仅历史 warning)。

- [ ] **Step 5: Commit**

```bash
git add backend_nestjs/src/modules/post/post.controller.ts backend_nestjs/src/modules/post/post.module.ts backend_nestjs/src/app.module.ts
git commit -m "feat(nestjs): 岗位控制器与模块注册"
```

---

### Task 5: User 模块支持 postId 并返回 postName

**Files:**
- Modify: `backend_nestjs/src/modules/user/dto/create-user.dto.ts`
- Modify: `backend_nestjs/src/modules/user/dto/update-user.dto.ts`
- Modify: `backend_nestjs/src/modules/user/user.service.ts`
- Modify: `backend_nestjs/src/modules/user/user.service.spec.ts`

**Interfaces:**
- Consumes: `PrismaService`、`User` 模型(含新 `postId`)。
- Produces:
  - `CreateUserDto.postId?: number`、`UpdateUserDto.postId?: number`
  - `UserService.createUser`/`updateUser` 写入 `postId`
  - `getUserList`/`getUserInfo` 返回 `postName`(`未分配` 兜底)

- [ ] **Step 1: create-user.dto.ts 追加 postId**

在 `roles?: string[];` 之后(类末尾)追加:

```ts
  /**
   * 岗位 ID（可选）
   *
   * 用户可选绑定一个岗位（单岗位），岗位需存在。
   */
  @ApiPropertyOptional({ description: '岗位ID' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '岗位ID必须是整数' })
  @Min(1, { message: '请选择岗位' })
  postId?: number;
```

注意:文件顶部需已有 `IsInt`、`Min`、`Type` 的 import(已在 CreateUserDto 顶部存在,`Type` 已导入)。确认 `Min` 已在 import 中(create-user.dto 顶部已 `import { ..., IsInt, Min } from 'class-validator'`)。

- [ ] **Step 2: update-user.dto.ts 追加 postId**

在 `roles?: string[];` 之后(类末尾)追加:

```ts
  /**
   * 岗位 ID（可选）
   */
  @ApiPropertyOptional({ description: '岗位ID' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '岗位ID必须是整数' })
  @Min(1, { message: '请选择岗位' })
  postId?: number;
```

`IsInt`、`Min`、`Type` 已在 UpdateUserDto 顶部导入。

- [ ] **Step 3: user.service.ts 增加岗位校验辅助方法**

在 `appendDepartmentNames` 方法之前新增:

```ts
  /**
   * 校验岗位存在
   */
  private async ensurePostExists(postId: number) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deleteTime: null },
    });

    if (!post) {
      throw new BadRequestException('岗位不存在');
    }

    return post;
  }
```

- [ ] **Step 4: user.service.ts 的 createUser 写入 postId**

在 `await this.ensureDepartmentExists(createUserDto.departmentId);` 之后追加:

```ts
    if (createUserDto.postId !== undefined) {
      await this.ensurePostExists(createUserDto.postId);
    }
```

并在 `data` 对象内追加(在 `avatar: createUserDto.avatar ?? null,` 之后):

```ts
        postId: createUserDto.postId ?? null,
```

- [ ] **Step 5: user.service.ts 的 updateUser 写入 postId**

在 `if (updateUserDto.departmentId !== undefined) { ... }` 块之后追加:

```ts
    if (updateUserDto.postId !== undefined) {
      await this.ensurePostExists(updateUserDto.postId);
      updateData.postId = updateUserDto.postId;
    }
```

- [ ] **Step 6: user.service.ts 补充岗位名称映射**

将 `appendDepartmentNames` 方法整体替换为(同时补充岗位名称):

```ts
  /**
   * 为用户列表补充部门名称与岗位名称
   */
  private async appendDepartmentNames(users: User[]) {
    const departmentIds = Array.from(
      new Set(
        users
          .map((user) => user.departmentId)
          .filter((id): id is number => typeof id === 'number'),
      ),
    );

    const postIds = Array.from(
      new Set(
        users
          .map((user) => user.postId)
          .filter((id): id is number => typeof id === 'number'),
      ),
    );

    const [departments, posts] = await Promise.all([
      departmentIds.length > 0
        ? this.prisma.department.findMany({
            where: { id: { in: departmentIds }, deleteTime: null },
          })
        : Promise.resolve([]),
      postIds.length > 0
        ? this.prisma.post.findMany({
            where: { id: { in: postIds }, deleteTime: null },
          })
        : Promise.resolve([]),
    ]);
    const departmentNameMap = new Map(
      departments.map((department) => [department.id, department.name]),
    );
    const postNameMap = new Map(posts.map((post) => [post.id, post.name]));

    return users.map((user) => {
      const { password: _password, ...userWithoutPassword } = user;
      return {
        ...userWithoutPassword,
        roles: parseCsvArray(user.roles),
        departmentName:
          user.departmentId !== null && user.departmentId !== undefined
            ? (departmentNameMap.get(user.departmentId) ?? '未分配')
            : '未分配',
        postName:
          user.postId !== null && user.postId !== undefined
            ? (postNameMap.get(user.postId) ?? '未分配')
            : '未分配',
      };
    });
  }
```

注意:此方法名 `appendDepartmentNames` 保持原名(避免连带改动调用点),实际职责扩展为部门+岗位。若更愿意重命名为 `appendOrgNames`,需同步替换 `getUserList` 中的调用处。

- [ ] **Step 7: user.service.ts 的 getUserInfo 补充 postName**

在 `getUserInfo` 方法中,`return` 前按 `user.postId` 查询岗位名并合并:

```ts
    // 查询岗位名称（若有）
    let postName = '未分配';
    if (user.postId !== null && user.postId !== undefined) {
      const post = await this.prisma.post.findFirst({
        where: { id: user.postId, deleteTime: null },
      });
      postName = post?.name ?? '未分配';
    }

    const { password: _password, ...userInfo } = user;
```

并将 `data` 对象改为:

```ts
      data: {
        ...userInfo,
        roles: parseCsvArray(user.roles),
        postName,
      },
```

- [ ] **Step 8: 扩展 user.service.spec.ts 测试 postName**

在现有 `it('returns departmentName in the user list', ...)` 之后追加两个用例:

```ts
  it('returns postName in the user list', async () => {
    prisma.user.findMany.mockResolvedValue([
      {
        id: 2,
        username: 'wangwu',
        password: 'hashed',
        name: '王五',
        departmentId: 1,
        postId: 3,
        roles: '',
      },
    ]);
    prisma.user.count.mockResolvedValue(1);
    prisma.department.findMany.mockResolvedValue([{ id: 1, name: '研发部' }]);
    prisma.post.findMany.mockResolvedValue([{ id: 3, name: '工程师' }]);

    const result = await service.getUserList({ pageNum: 1, pageSize: 10 });

    expect(result.data.list).toEqual([
      expect.objectContaining({ id: 2, postId: 3, postName: '工程师' }),
    ]);
  });

  it('saves postId when creating a user', async () => {
    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.department.findFirst.mockResolvedValueOnce({ id: 1, name: '研发部' });
    prisma.post.findFirst.mockResolvedValueOnce({ id: 3, name: '工程师' });
    prisma.user.create.mockResolvedValue({ id: 1 });

    await service.createUser({
      name: '王五',
      username: 'wangwu',
      password: '123456',
      departmentId: 1,
      postId: 3,
    });

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          departmentId: 1,
          postId: 3,
        }),
      }),
    );
  });
```

同时,`createPrisma()` mock 对象需增加 `post` delegate:

```ts
const createPrisma = () => ({
  user: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  department: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
  post: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
});
```

- [ ] **Step 9: 运行 user.service 测试确认通过**

```bash
cd backend_nestjs
pnpm test -- src/modules/user/user.service.spec.ts
```

预期:PASS(原有 3 例 + 新增 2 例全过)。

- [ ] **Step 10: 后端整体检查**

```bash
cd backend_nestjs
pnpm check
pnpm build
```

预期:两者 exit 0。

- [ ] **Step 11: Commit**

```bash
git add backend_nestjs/src/modules/user
git commit -m "feat(nestjs): 用户支持岗位 postId 并返回岗位名称"
```

---

### Task 6: 前端类型与 API 封装

**Files:**
- Modify: `fronted_vite/src/api/interface/index.ts`
- Modify: `fronted_vite/src/api/modules/system.ts`

**Interfaces:**
- Consumes: 后端 `/api/system/posts` 路由与 `UserItem` 的 `postName` 字段。
- Produces:
  - `Post` 命名空间:`BasePost`、`QueryPost`、`CreatePost`、`UpdatePost`、`PostItem`
  - `SystemUser.BaseUser.postId?: number`、`SystemUser.UserItem.postName?: string`
  - API 函数:`getPostList(params)`、`addPost(data)`、`editPost(data)`、`delPost(id)`

- [ ] **Step 1: interface/index.ts 新增 Post 命名空间**

在 `Department` 命名空间之后、`Auth` 命名空间之前插入:

```ts
//岗位管理模块
export namespace Post {
  export interface BasePost {
    name: string;       // 岗位名称
    code: string;       // 岗位编码
    sort: number;       // 排序
    status: boolean;    // 状态
    remark?: string;    // 备注
  }

  export interface QueryPost extends ReqPage {
    name?: string;
    code?: string;
    status?: boolean;
    [key: string]: unknown;
  }

  export interface CreatePost extends BasePost { }

  export interface UpdatePost extends Partial<BasePost> {
    id: number;
  }

  export interface PostItem extends BasePost {
    id: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}
```

- [ ] **Step 2: interface/index.ts 扩展 SystemUser**

`SystemUser.BaseUser` 接口内 `departmentId: number;` 之后追加:

```ts
    postId?: number;       // 岗位ID（可选，单岗位）
```

`SystemUser.UserItem` 接口内 `departmentName?: string;` 之后追加:

```ts
    postName?: string;     // 岗位名称（列表冗余展示）
```

- [ ] **Step 3: system.ts 新增岗位 API**

在文件末尾追加:

```ts
//岗位列表
export const getPostList = (params: Post.QueryPost) => {
  return http.get<ResPage<Post.PostItem>>(PORT1 + `/posts`, params);
};
//新增岗位
export const addPost = (data: Post.CreatePost) => {
  return http.post<void>(PORT1 + `/posts`, data);
};
//编辑岗位
export const editPost = (data: Post.UpdatePost) => {
  return http.put<void>(PORT1 + `/posts/${data.id}`, data);
};
//删除岗位
export const delPost = (id: number | string) => {
  return http.delete<void>(PORT1 + `/posts/${id}`);
};
```

并在顶部 import 中补充 `Post`:

```ts
import type { ResPage, Menu, SystemUser, Role, Auth, System, Dictionary, Department, Post } from "@/api/interface/index";
```

- [ ] **Step 4: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0(仅历史 warning)。

- [ ] **Step 5: Commit**

```bash
git add fronted_vite/src/api
git commit -m "feat(frontend): 新增岗位 API 与类型"
```

---

### Task 7: 岗位管理页面

**Files:**
- Create: `fronted_vite/src/views/system/postManage/index.vue`
- Create: `fronted_vite/src/views/system/postManage/components/PostDrawer.vue`

**Interfaces:**
- Consumes: Task 6 的 `getPostList`/`addPost`/`editPost`/`delPost`、`Post` 命名空间、`useHandleData`、`ProTable`。
- Produces: 页面组件 `postManage`(script setup name),供菜单 `component: '/system/postManage/index'` 动态加载。

- [ ] **Step 1: 创建 PostDrawer.vue**

```vue
<template>
  <el-drawer v-model="drawerVisible" :destroy-on-close="true" size="450px" :title="`${drawerProps.title}岗位`">
    <el-form ref="ruleFormRef" label-width="110px" label-suffix=" :" :rules="rules" :disabled="drawerProps.isView"
      :model="drawerProps.row" :hide-required-asterisk="drawerProps.isView">
      <el-form-item label="岗位名称" prop="name">
        <el-input v-model="drawerProps.row!.name" placeholder="请填写岗位名称" clearable></el-input>
      </el-form-item>
      <el-form-item label="岗位编码" prop="code">
        <el-input v-model="drawerProps.row!.code" placeholder="请填写岗位编码" clearable></el-input>
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input-number v-model="drawerProps.row!.sort" :min="0" placeholder="请输入排序" style="width: 100%"></el-input-number>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-radio-group v-model="drawerProps.row!.status">
          <el-radio :value="true">正常</el-radio>
          <el-radio :value="false">禁用</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="备注" prop="remark">
        <el-input v-model="drawerProps.row!.remark" type="textarea" :rows="3" placeholder="请填写备注" clearable></el-input>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button v-show="!drawerProps.isView" type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="PostDrawer">
import { ref, reactive } from "vue";
import { ElMessage, type FormInstance } from "element-plus";
import type { Post } from "@/api/interface";

const rules = reactive({
  name: [{ required: true, message: "请填写岗位名称" }],
  code: [{ required: true, message: "请填写岗位编码" }],
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<Post.CreatePost>;
  api?: (params: Partial<Post.CreatePost>) => Promise<unknown>;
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
        await drawerProps.value.api!(drawerProps.value.row);
        ElMessage.success({ message: `${drawerProps.value.title}岗位成功！` });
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

- [ ] **Step 2: 创建 index.vue**

```vue
<template>
  <div class="table-box">
    <ProTable ref="proTable" title="岗位列表" row-key="id" :columns="columns" :requestApi="getPostList" :pagination="true">
      <template #tableHeader>
        <el-button type="primary" :icon="CirclePlus" @click="openDrawer('新增')">新增岗位 </el-button>
      </template>
      <template #status="scope">
        <el-tag :type="scope.row.status ? 'success' : 'danger'">{{ scope.row.status ? '正常' : '禁用' }}</el-tag>
      </template>
      <template #operation="scope">
        <el-button type="primary" link :icon="EditPen" @click="openDrawer('编辑', scope.row)"> 编辑 </el-button>
        <el-button type="primary" link :icon="Delete" @click="handleDelPost(scope.row)"> 删除 </el-button>
      </template>
    </ProTable>
    <PostDrawer ref="drawerRef" />
  </div>
</template>

<script setup lang="ts" name="postManage">
import { ref } from "vue";
import { Delete, EditPen, CirclePlus } from "@element-plus/icons-vue";
import ProTable from "@/components/ProTable/index.vue";
import { getPostList, addPost, editPost, delPost } from '@/api/modules/system'
import { useHandleData } from "@/hooks/useHandleData";
import type { Post } from "@/api/interface";
import type { ProTableInstance, ColumnProps } from "@/components/ProTable/interface";
import PostDrawer from "@/views/system/postManage/components/PostDrawer.vue";

const proTable = ref<ProTableInstance>();

const columns: ColumnProps<Post.PostItem>[] = [
  { prop: "id", label: "ID" },
  { prop: "name", label: "岗位名称", search: { el: "input" } },
  { prop: "code", label: "岗位编码", search: { el: "input" } },
  { prop: "sort", label: "排序" },
  {
    prop: "status",
    label: "状态",
    search: {
      el: "select",
      props: { placeholder: "请选择状态" }
    },
    enum: [
      { label: "正常", value: true },
      { label: "禁用", value: false }
    ]
  },
  { prop: "remark", label: "备注" },
  { prop: "createTime", label: "创建时间" },
  { prop: "operation", label: "操作", width: 180, fixed: "right" }
];

const drawerRef = ref<InstanceType<typeof PostDrawer> | null>(null);

const openDrawer = (title: string, row: Partial<Post.PostItem> = {}) => {
  const rowData = title === "编辑" ? row : {};
  const params = {
    title,
    isView: title === "查看",
    row: rowData,
    api: title === "新增" ? addPost : title === "编辑" ? editPost : undefined,
    getTableList: proTable.value?.getTableList
  };
  drawerRef.value?.acceptParams(params);
};

const handleDelPost = async (row: Partial<Post.PostItem>) => {
  await useHandleData(delPost, row.id, `删除【${row.name}】岗位`);
  proTable.value?.getTableList?.();
};
</script>
```

- [ ] **Step 3: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0。

- [ ] **Step 4: Commit**

```bash
git add fronted_vite/src/views/system/postManage
git commit -m "feat(frontend): 新增岗位管理页面"
```

---

### Task 8: 菜单与角色权限数据

**Files:**
- Modify: 数据库 `menu`、`role` 表(通过 DBX SQL 执行)

**Interfaces:**
- Consumes: 现有菜单树(系统管理 id=60)、admin 角色 id=1。
- Produces: 新菜单行(id 自增,path `/system/postManage`),admin 角色 `useMenus` 追加该 id。

- [ ] **Step 1: 用 DBX 插入岗位管理菜单**

执行(SQL 中 `update_time` 无默认值需显式提供):

```sql
INSERT INTO menu (`index`, parentId, type, path, name, nameZH, component, meta, status, update_time) VALUES
(0, 60, 1, '/system/postManage', 'postManage', '岗位管理', '/system/postManage/index', '{"icon": "Briefcase", "title": "岗位管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}', 1, NOW(6));
```

- [ ] **Step 2: 查询新菜单 id**

```sql
SELECT id FROM menu WHERE path = '/system/postManage' AND delete_time IS NULL;
```

记录返回的 `id`(记为 `<postMenuId>`,预计 80 或更大)。

- [ ] **Step 3: admin 角色 useMenus 追加新菜单 id**

```sql
UPDATE role SET useMenus = CONCAT(useMenus, ',<postMenuId>'), update_time = NOW(6) WHERE id = 1;
```

将 `<postMenuId>` 替换为 Step 2 得到的真实 id。

- [ ] **Step 4: 验证菜单接口返回新菜单**

启动后端(需先 `pnpm build`)并直签 admin token,请求 `GET /api/system/menus/current`,确认系统管理子项包含 `/system/postManage` 岗位管理。

- [ ] **Step 5: Commit(如数据变更需记录,SQL 无法 git 化则跳过)**

若后续以迁移/种子脚本固化则提交;当前 db push 模式无 SQL 迁移文件,数据变更直接生效,无需 commit。

---

### Task 9: 用户管理联动岗位

**Files:**
- Modify: `fronted_vite/src/views/system/userManage/index.vue`
- Modify: `fronted_vite/src/views/system/userManage/components/UserDrawer.vue`

**Interfaces:**
- Consumes: Task 6 的 `getPostList`、`Post.PostItem`;Task 5 后端返回的 `postName`/`postId`。
- Produces: 用户列表新增"岗位"列;用户表单新增"岗位"下拉。

- [ ] **Step 1: userManage/index.vue 加载岗位选项**

在 `import` 区将 `getDepartmentList` import 行补充 `getPostList`:

```ts
import {
  getSystemUserList,
  createSystemUser,
  updateSystemUser,
  deleteSystemUser,
  getDepartmentList,
  getPostList
} from "@/api/modules/system";
```

在 `import type { SystemUser, Department } from "@/api/interface";` 行改为补充 `Post`:

```ts
import type { SystemUser, Department, Post } from "@/api/interface";
```

在 `const departmentOptions = ref<Department.DepartmentItem[]>([]);` 之后追加:

```ts
const postOptions = ref<Post.PostItem[]>([]);

const getPostOptions = async () => {
  const result = await getPostList({ pageNum: 1, pageSize: 999 });
  postOptions.value = result.data.list ?? [];
  return postOptions.value;
};

const ensurePostOptions = async () => {
  if (postOptions.value.length > 0) return;
  await getPostOptions();
};
```

- [ ] **Step 2: userManage/index.vue 新增岗位列**

在 `departmentId` 列之后插入:

```ts
  {
    prop: "postId",
    label: "岗位",
    enum: getPostOptions,
    fieldNames: { label: "name", value: "id" },
    isFilterEnum: false,
    search: { el: "select", props: { filterable: true, clearable: true, placeholder: "请选择岗位" } },
    render: scope => scope.row.postName || "未分配"
  },
```

- [ ] **Step 3: userManage/index.vue openDrawer 传入 postOptions**

在 `openDrawer` 函数中,`await ensureDepartmentOptions();` 之后追加:

```ts
  await ensurePostOptions();
```

并在传给 drawer 的 `params` 对象内追加:

```ts
    postOptions: postOptions.value
```

- [ ] **Step 4: UserDrawer.vue 新增 postOptions prop 与岗位下拉**

在 `import type { SystemUser, Department } from "@/api/interface";` 行改为:

```ts
import type { SystemUser, Department, Post } from "@/api/interface";
```

`createDefaultUser` 内 `status: true` 之后追加:

```ts
  postId: undefined,
```

`DrawerProps` 接口 `departmentOptions: Department.DepartmentItem[];` 之后追加:

```ts
  postOptions: Post.PostItem[];
```

`drawerProps` 初始值内 `departmentOptions: []` 之后追加:

```ts
  postOptions: []
```

`acceptParams` 内 `departmentOptions.value = params.departmentOptions;` 之后追加:

```ts
  postOptions.value = params.postOptions;
```

组件内 `const departmentOptions = ref<Department.DepartmentItem[]>([]);` 之后追加:

```ts
const postOptions = ref<Post.PostItem[]>([]);
```

在 `<el-form-item label="所属部门" prop="departmentId">` 的 `</el-form-item>` 之后插入岗位表单项:

```html
      <el-form-item label="岗位" prop="postId">
        <el-select v-model="drawerProps.row.postId" clearable filterable placeholder="请选择岗位" style="width: 100%">
          <el-option v-for="item in postOptions" :key="item.id" :label="item.name" :value="item.id" />
        </el-select>
      </el-form-item>
```

- [ ] **Step 5: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0。

- [ ] **Step 6: Commit**

```bash
git add fronted_vite/src/views/system/userManage
git commit -m "feat(frontend): 用户管理联动岗位选择与展示"
```

---

### Task 10: 端到端冒烟验证与清理

**Files:**
- 无(仅运行与数据操作)

**Interfaces:**
- Consumes: Task 1-9 全部产物。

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

记录返回的 PID,后续用于停止。

- [ ] **Step 3: 岗位 CRUD 冒烟(Node 脚本)**

用 JWT 直签脚本(secret `256257282931`,payload `{sub:'1',username:'admin',roles:['1']}`)依次调用:

1. `POST /api/system/posts` 创建岗位 `{name:'测试岗', code:'test_post', sort:1, status:true, remark:'冒烟'}`,预期 code 201;
2. `POST /api/system/posts` 重复 code 再创建,预期 400 `岗位编码已存在`;
3. `GET /api/system/posts?pageNum=1&pageSize=10`,预期列表含测试岗;
4. `PUT /api/system/posts/:id` 改名,预期 200;
5. `GET /api/system/posts/:id`,预期名字已更新;
6. 创建临时用户绑定该岗位(`POST /api/system/users`,departmentId 用 6,postId 用岗位 id),预期 201;
7. `DELETE /api/system/posts/:id`(仍有用户引用),预期 400 `该岗位下存在用户，不能删除`;
8. 删除临时用户(`DELETE /api/system/users/:uid`),预期 200;
9. `DELETE /api/system/posts/:id`,预期 200;
10. `GET /api/system/users?pageNum=1&pageSize=10`(绑定过一个真实存在岗位),确认列表项含 `postName` 字段。

- [ ] **Step 4: 清理测试数据**

删除冒烟创建的岗位、临时用户;若验证期间产生了操作日志,调用 `DELETE /api/system/logs/operation` 与 `DELETE /api/system/logs/login` 清空。

- [ ] **Step 5: 停止后端**

```bash
Stop-Process -Id <PID> -Force
```

- [ ] **Step 6: 最终 commit**

```bash
git add -A
git commit -m "feat: 岗位管理模块联调完成"
```

如工作区无额外变更可跳过。

---

## Self-Review 记录

**1. Spec coverage:**
- Post 模型 + User.postId → Task 1 ✓
- 三个 DTO → Task 2 ✓
- PostService(列表/详情/创建/编辑/删除+code 唯一+引用校验)→ Task 3 ✓
- Controller+Module+注册 → Task 4 ✓
- User DTO postId + service 写入/返回 postName → Task 5 ✓
- 前端类型/API → Task 6 ✓
- 岗位页面 → Task 7 ✓
- 菜单+角色权限 → Task 8 ✓
- 用户管理联动 → Task 9 ✓
- 冒烟验证 → Task 10 ✓
- 边界项(单岗位、全局、无外键、无角色关系)→ 设计即按此,无需额外任务 ✓

**2. Placeholder scan:** 无 TBD/TODO;每个步骤含具体代码或命令。Task 8 的 `<postMenuId>` 是待查询的动态值,步骤中已说明替换来源,属运行时取值而非占位符。

**3. Type consistency:**
- `postId` 在 DTO/schema/前端类型/页面渲染统一为 `postId?: number`(UserItem 为 `number | undefined`)。✓
- `postName` 在 user.service 与前端 UserItem 一致。✓
- API 函数名 `getPostList/addPost/editPost/delPost` 在前端接口与页面调用处一致。✓
- `PostService` 方法名 `getPostList/getPostDetail/createPost/updatePost/deletePost` 在 controller 调用处一致。✓
- `ensurePostExists` 在 user.service 内两处调用一致。✓
