# 两级字典重构 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将字典模块重构为标准两级结构(字典类型 DictType + 字典数据 DictData),彻底移除旧扁平 `dictionary` 表/接口/前端,前端改为"左侧类型列表 + 右侧键值对列表"双栏交互。

**Architecture:** 后端 `prisma` 移除 `Dictionary` 模型、新增 `DictType`/`DictData` 模型。字典模块拆为 `DictTypeController`(`/api/system/dict-types`)与 `DictDataController`(`/api/system/dict-data`)两个 controller + 两个 service。前端新增 `DictType`/`DictData` 命名空间与 API,重写 `dictManage/index.vue` 为双栏(类型 Drawer + 数据 Drawer)。

**Tech Stack:** NestJS 11 + Prisma 7(MySQL)+ class-validator + Jest(可运行);Vue 3 + Element Plus + ProTable。

## Global Constraints

- 统一使用 `pnpm`,禁止 `npm`/`yarn`。
- 后端验证:`cd backend_nestjs && pnpm check`(tsc 0 errors)、`pnpm build`;schema 变更后 `pnpm prisma:push` + `pnpm prisma:generate`。
- 单元测试:`cd backend_nestjs && pnpm test -- <spec 相对路径>`(Jest 已修复,必须真实跑通)。
- 前端验证:`cd fronted_vite && pnpm check`、`pnpm build`。
- 软删除:查询必须带 `deleteTime: null` 过滤,删除用 `updateMany` 置 `deleteTime`。
- 所有 JSON 接口统一返回 `{ code, message, data }`;分页返回 `{ list, total, pageNum, pageSize }`。
- 前端 API 类型与后端 DTO/返回值必须同步更新。
- Controller 只处理路由/参数/认证/Swagger;业务逻辑放 Service。
- 写操作加 `@OperationLog('字典管理')`。
- `prisma/schema.prisma` 是唯一 schema 来源。
- 提交信息 `<type>(<scope>): <subject>`,scope 用 `nestjs` / `frontend` / `docs`。
- 中文 JSDoc/注释说明业务语义。
- 字典状态 `status`:`0`=禁用 `1`=启用;数据 `tag`:`success/info/warning/danger`(默认 info)。
- Update 类 DTO 手动声明全可选字段(无默认值),禁止 `PartialType`(避免默认值泄漏,见 config/notice 先例)。
- 删除类型前引用校验:只查 `DictData` 中 `deleteTime: null` 且 `dictType` 匹配的记录。
- `dictType` 唯一校验含软删行(避免 P2002,见 Config `assertKeyAvailable` 先例)。

---

### Task 1: Prisma 移除 Dictionary、新增 DictType 与 DictData

**Files:**
- Modify: `backend_nestjs/prisma/schema.prisma`

**Interfaces:**
- Consumes: 现有 `@map`/`@@map` 约定。
- Produces: `DictType`(表 `dict_type`)、`DictData`(表 `dict_data`)模型;`Dictionary` 模型被移除。后续所有任务依赖 Prisma 客户端包含新类型。

- [ ] **Step 1: 删除 schema.prisma 中的 Dictionary 模型**

找到 `model Dictionary { ... }`(含 `@@map("dictionary")`)整段删除。

- [ ] **Step 2: 在 schema.prisma 末尾追加 DictType 与 DictData 模型**

在 `Config` 模型之后追加:

```prisma
model DictType {
  id         Int       @id @default(autoincrement())
  name       String    @db.VarChar(100)
  dictType   String    @unique @db.VarChar(100)
  status     Int       @default(1)
  remark     String?   @db.VarChar(500)
  createTime DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("dict_type")
}

model DictData {
  id         Int       @id @default(autoincrement())
  dictType   String    @db.VarChar(100)
  label      String    @db.VarChar(100)
  value      String    @db.VarChar(100)
  tag        String    @default("info") @db.VarChar(20)
  sort       Int       @default(0)
  status     Int       @default(1)
  createTime DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("dict_data")
}
```

- [ ] **Step 3: 推送 schema 并重新生成客户端**

```bash
cd backend_nestjs
pnpm prisma:push
pnpm prisma:generate
```

预期:两命令 exit 0。

- [ ] **Step 4: 验证表已创建、旧表已移除**

DBX 执行:`SHOW TABLES LIKE 'dict_%';` 返回 `dict_type`、`dict_data`;`SHOW TABLES LIKE 'dictionary';` 返回空。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0。**注意**:此步骤可能报错——`dictionary.service.ts`/`controller.ts` 仍引用已移除的 `Prisma.Dictionary`。若有 error,允许暂时未通过(后续 Task 5 会重写这些文件);仅记录当前 error 状态即可,不要在本任务修复。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/prisma/schema.prisma
git commit -m "feat(nestjs): 新增 DictType/DictData 模型并移除 Dictionary"
```

---

### Task 2: 字典类型与字典数据 DTO

**Files:**
- Create: `backend_nestjs/src/modules/dictionary/dto/create-dict-type.dto.ts`
- Create: `backend_nestjs/src/modules/dictionary/dto/update-dict-type.dto.ts`
- Create: `backend_nestjs/src/modules/dictionary/dto/dict-type-list-query.dto.ts`
- Create: `backend_nestjs/src/modules/dictionary/dto/create-dict-data.dto.ts`
- Create: `backend_nestjs/src/modules/dictionary/dto/update-dict-data.dto.ts`
- Create: `backend_nestjs/src/modules/dictionary/dto/dict-data-list-query.dto.ts`
- Delete: `backend_nestjs/src/modules/dictionary/dto/create-dictionary.dto.ts`
- Delete: `backend_nestjs/src/modules/dictionary/dto/update-dictionary.dto.ts`
- Delete: `backend_nestjs/src/modules/dictionary/dto/dictionary-list-query.dto.ts`

**Interfaces:**
- Consumes: 无。
- Produces:
  - `CreateDictTypeDto`:`name: string`、`dictType: string`、`status?: number = 1`、`remark?: string`
  - `UpdateDictTypeDto`:全可选无默认值(name?/dictType?/status?/remark?)
  - `DictTypeListQueryDto`:`pageNum?=1`、`pageSize?=10`、`name?`、`dictType?`、`status?`
  - `CreateDictDataDto`:`dictType: string`、`label: string`、`value: string`、`tag?: string = 'info'`、`sort?: number = 0`、`status?: number = 1`
  - `UpdateDictDataDto`:全可选无默认值(dictType?/label?/value?/tag?/sort?/status?)
  - `DictDataListQueryDto`:`dictType: string`(必填)、`pageNum?=1`、`pageSize?=10`、`label?`、`value?`、`status?`

- [ ] **Step 1: 创建 create-dict-type.dto.ts**

```ts
/**
 * @file create-dict-type.dto.ts
 * @description 创建字典类型 DTO
 */
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 创建字典类型
 */
export class CreateDictTypeDto {
  @ApiProperty({ description: '类型名称' })
  @IsString()
  @IsNotEmpty({ message: '类型名称不能为空' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ description: '类型编码（唯一，如 sys_user_sex）' })
  @IsString()
  @IsNotEmpty({ message: '类型编码不能为空' })
  @MaxLength(100)
  dictType: string;

  @ApiPropertyOptional({ description: '状态：0=禁用 1=启用', default: 1 })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  status?: number = 1;

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark?: string;
}
```

- [ ] **Step 2: 创建 update-dict-type.dto.ts**(手动声明,无默认值)

```ts
/**
 * @file update-dict-type.dto.ts
 * @description 编辑字典类型 DTO
 *
 * 注意：不能直接使用 PartialType(CreateDictTypeDto)，因为其 status 带默认值，
 * PartialType 会继承默认值导致部分更新时未传字段被重置。手动声明为纯可选字段。
 */
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 编辑字典类型
 */
export class UpdateDictTypeDto {
  @ApiPropertyOptional({ description: '类型名称' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ description: '类型编码' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  dictType?: string;

  @ApiPropertyOptional({ description: '状态：0=禁用 1=启用' })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  status?: number;

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark?: string;
}
```

- [ ] **Step 3: 创建 dict-type-list-query.dto.ts**

```ts
/**
 * @file dict-type-list-query.dto.ts
 * @description 字典类型列表查询 DTO
 */
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 字典类型列表查询参数
 */
export class DictTypeListQueryDto {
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

  @ApiPropertyOptional({ description: '类型名称' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: '类型编码' })
  @IsOptional()
  @IsString()
  dictType?: string;

  @ApiPropertyOptional({ description: '状态' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  status?: number;
}
```

- [ ] **Step 4: 创建 create-dict-data.dto.ts**

```ts
/**
 * @file create-dict-data.dto.ts
 * @description 创建字典数据 DTO
 */
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 创建字典数据
 */
export class CreateDictDataDto {
  @ApiProperty({ description: '所属字典类型编码' })
  @IsString()
  @IsNotEmpty({ message: '所属字典类型不能为空' })
  @MaxLength(100)
  dictType: string;

  @ApiProperty({ description: '显示文本' })
  @IsString()
  @IsNotEmpty({ message: '显示文本不能为空' })
  @MaxLength(100)
  label: string;

  @ApiProperty({ description: '实际值' })
  @IsString()
  @IsNotEmpty({ message: '实际值不能为空' })
  @MaxLength(100)
  value: string;

  @ApiPropertyOptional({
    description: '标签类型：success/info/warning/danger',
    default: 'info',
  })
  @IsOptional()
  @IsString()
  @IsIn(['success', 'info', 'warning', 'danger'])
  tag?: string = 'info';

  @ApiPropertyOptional({ description: '排序值', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number = 0;

  @ApiPropertyOptional({ description: '状态：0=禁用 1=启用', default: 1 })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  status?: number = 1;
}
```

注意:需要 import `Type` from `class-transformer`(上面代码用到了 `@Type`)。

- [ ] **Step 5: 创建 update-dict-data.dto.ts**(手动声明,无默认值)

```ts
/**
 * @file update-dict-data.dto.ts
 * @description 编辑字典数据 DTO
 *
 * 注意：不能直接使用 PartialType(CreateDictDataDto)，因为其 tag/sort/status 带默认值，
 * PartialType 会继承默认值导致部分更新时未传字段被重置。手动声明为纯可选字段。
 */
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 编辑字典数据
 */
export class UpdateDictDataDto {
  @ApiPropertyOptional({ description: '所属字典类型编码' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  dictType?: string;

  @ApiPropertyOptional({ description: '显示文本' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  label?: string;

  @ApiPropertyOptional({ description: '实际值' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  value?: string;

  @ApiPropertyOptional({ description: '标签类型' })
  @IsOptional()
  @IsString()
  @IsIn(['success', 'info', 'warning', 'danger'])
  tag?: string;

  @ApiPropertyOptional({ description: '排序值' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number;

  @ApiPropertyOptional({ description: '状态：0=禁用 1=启用' })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  status?: number;
}
```

- [ ] **Step 6: 创建 dict-data-list-query.dto.ts**

```ts
/**
 * @file dict-data-list-query.dto.ts
 * @description 字典数据列表查询 DTO
 */
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 字典数据列表查询参数
 */
export class DictDataListQueryDto {
  @ApiProperty({ description: '所属字典类型编码' })
  @IsString()
  @IsNotEmpty({ message: '所属字典类型不能为空' })
  dictType: string;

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

  @ApiPropertyOptional({ description: '显示文本' })
  @IsOptional()
  @IsString()
  label?: string;

  @ApiPropertyOptional({ description: '实际值' })
  @IsOptional()
  @IsString()
  value?: string;

  @ApiPropertyOptional({ description: '状态' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  status?: number;
}
```

- [ ] **Step 7: 删除旧字典 DTO**

```bash
rm backend_nestjs/src/modules/dictionary/dto/create-dictionary.dto.ts
rm backend_nestjs/src/modules/dictionary/dto/update-dictionary.dto.ts
rm backend_nestjs/src/modules/dictionary/dto/dictionary-list-query.dto.ts
```

- [ ] **Step 8: 类型检查**

```bash
cd backend_nestjs
pnpm type-check
```

预期:**此步骤可能失败**(旧 dictionary.service/controller 仍引用已删除的 Dictionary 类型与旧 DTO)。若有 error,记录即可,不在此任务修复(Task 5 重写这些文件)。若恰好通过,继续。

- [ ] **Step 9: Commit**

```bash
git add backend_nestjs/src/modules/dictionary/dto
git commit -m "feat(nestjs): 新增字典类型与字典数据 DTO 并移除旧 DTO"
```

---

### Task 3: DictTypeService(TDD,spec 真实运行)

**Files:**
- Create: `backend_nestjs/src/modules/dictionary/dict-type.service.spec.ts`
- Create: `backend_nestjs/src/modules/dictionary/dict-type.service.ts`

**Interfaces:**
- Consumes: `PrismaService`(`this.prisma.dictType`/`this.prisma.dictData`)、Task 2 DTO。
- Produces:
  - `getDictTypeList(query)` 分页
  - `getDictTypeDetail(id)`(不存在抛 `NotFoundException`)
  - `createDictType(dto)`(dictType 唯一校验含软删行)
  - `updateDictType(id, dto)`(dictType 唯一校验排除自身含软删行)
  - `deleteDictType(id)`(该类型下存在未删除数据时抛 `BadRequestException('该字典类型下存在数据，不能删除')`;软删除)

- [ ] **Step 1: 创建 dict-type.service.spec.ts**

```ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { DictTypeService } from './dict-type.service';

const createPrisma = () => ({
  dictType: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  dictData: {
    findFirst: jest.fn(),
  },
});

describe('DictTypeService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: DictTypeService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new DictTypeService(prisma as unknown as PrismaService);
  });

  it('returns paginated types filtered by name', async () => {
    prisma.dictType.findMany.mockResolvedValue([
      { id: 1, name: '用户性别', dictType: 'sys_user_sex' },
    ]);
    prisma.dictType.count.mockResolvedValue(1);

    const result = await service.getDictTypeList({
      pageNum: 1,
      pageSize: 10,
      name: '用户',
    });

    expect(result.data.total).toBe(1);
    expect(prisma.dictType.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          name: { contains: '用户' },
        }),
      }),
    );
  });

  it('throws NotFoundException when type does not exist', async () => {
    prisma.dictType.findFirst.mockResolvedValue(null);

    await expect(service.getDictTypeDetail(99)).rejects.toThrow(NotFoundException);
  });

  it('rejects creating a type with duplicate dictType', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce({
      id: 2,
      dictType: 'sys_user_sex',
    });

    await expect(
      service.createDictType({ name: '用户性别', dictType: 'sys_user_sex' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.dictType.create).not.toHaveBeenCalled();
  });

  it('rejects recreating a soft-deleted dictType', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce({
      id: 9,
      dictType: 'sys_user_sex',
      deleteTime: new Date(),
    });

    await expect(
      service.createDictType({ name: '用户性别', dictType: 'sys_user_sex' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a type when dictType is unique', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce(null);
    prisma.dictType.create.mockResolvedValue({ id: 1 });

    await service.createDictType({ name: '用户性别', dictType: 'sys_user_sex' });

    expect(prisma.dictType.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ dictType: 'sys_user_sex', status: 1 }),
      }),
    );
  });

  it('rejects deleting a type that still has data', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '用户性别',
      dictType: 'sys_user_sex',
    });
    prisma.dictData.findFirst.mockResolvedValueOnce({ id: 1, dictType: 'sys_user_sex' });

    await expect(service.deleteDictType(1)).rejects.toThrow(BadRequestException);
    expect(prisma.dictType.updateMany).not.toHaveBeenCalled();
  });

  it('soft-deletes a type with no data', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '用户性别',
      dictType: 'sys_user_sex',
    });
    prisma.dictData.findFirst.mockResolvedValueOnce(null);
    prisma.dictType.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteDictType(1);

    expect(result.code).toBe(200);
    expect(prisma.dictType.updateMany).toHaveBeenCalledWith(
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
pnpm test -- src/modules/dictionary/dict-type.service.spec.ts
```

预期:FAIL,`Cannot find module './dict-type.service'`。

- [ ] **Step 3: 实现 dict-type.service.ts**

```ts
/**
 * @file dict-type.service.ts
 * @description 字典类型服务 - 处理字典类型的 CRUD 与删除引用校验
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
import { CreateDictTypeDto } from './dto/create-dict-type.dto';
import { DictTypeListQueryDto } from './dto/dict-type-list-query.dto';
import { UpdateDictTypeDto } from './dto/update-dict-type.dto';

/**
 * 字典类型服务
 */
@Injectable()
export class DictTypeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分页查询字典类型列表
   */
  async getDictTypeList(query: DictTypeListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.DictTypeWhereInput = { deleteTime: null };

    if (filters.name) where.name = { contains: filters.name };
    if (filters.dictType) where.dictType = { contains: filters.dictType };
    if (filters.status !== undefined) where.status = filters.status;

    const [list, total] = await Promise.all([
      this.prisma.dictType.findMany({
        where,
        orderBy: { createTime: 'desc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.dictType.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 获取字典类型详情
   */
  async getDictTypeDetail(id: number) {
    const dictType = await this.prisma.dictType.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictType) {
      throw new NotFoundException('字典类型不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: dictType,
    };
  }

  /**
   * 创建字典类型
   */
  async createDictType(createDictTypeDto: CreateDictTypeDto) {
    await this.assertTypeAvailable(createDictTypeDto.dictType);

    await this.prisma.dictType.create({
      data: {
        name: createDictTypeDto.name,
        dictType: createDictTypeDto.dictType,
        status: createDictTypeDto.status ?? 1,
        remark: createDictTypeDto.remark ?? null,
      },
    });

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑字典类型
   */
  async updateDictType(id: number, updateDictTypeDto: UpdateDictTypeDto) {
    const dictType = await this.prisma.dictType.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictType) {
      throw new NotFoundException('字典类型不存在');
    }

    if (
      updateDictTypeDto.dictType !== undefined &&
      updateDictTypeDto.dictType !== dictType.dictType
    ) {
      await this.assertTypeAvailable(updateDictTypeDto.dictType, id);
    }

    const updateData: Prisma.DictTypeUpdateManyMutationInput = {};
    if (updateDictTypeDto.name !== undefined)
      updateData.name = updateDictTypeDto.name;
    if (updateDictTypeDto.dictType !== undefined)
      updateData.dictType = updateDictTypeDto.dictType;
    if (updateDictTypeDto.status !== undefined)
      updateData.status = updateDictTypeDto.status;
    if (updateDictTypeDto.remark !== undefined)
      updateData.remark = updateDictTypeDto.remark || null;

    const result = await this.prisma.dictType.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新字典类型失败');
    }

    return {
      code: 200,
      message: '字典类型更新成功',
      data: null,
    };
  }

  /**
   * 删除字典类型（软删除）
   */
  async deleteDictType(id: number) {
    const dictType = await this.prisma.dictType.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictType) {
      throw new BadRequestException('该字典类型不存在');
    }

    // 校验该类型下是否存在未删除的数据
    const referencedData = await this.prisma.dictData.findFirst({
      where: { dictType: dictType.dictType, deleteTime: null },
    });
    if (referencedData) {
      throw new BadRequestException('该字典类型下存在数据，不能删除');
    }

    const result = await this.prisma.dictType.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除字典类型失败');
    }

    return {
      code: 200,
      message: '字典类型删除成功',
      data: null,
    };
  }

  /**
   * 校验字典类型编码唯一（含软删行，避免 P2002）
   */
  private async assertTypeAvailable(dictType: string, excludeId?: number) {
    const existing = await this.prisma.dictType.findFirst({
      where: { dictType },
    });

    if (existing && existing.id !== excludeId) {
      throw new BadRequestException('字典类型编码已存在');
    }
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
cd backend_nestjs
pnpm test -- src/modules/dictionary/dict-type.service.spec.ts
```

预期:PASS,7 个用例全过。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs
pnpm type-check
```

预期:可能仍因旧 dictionary.service/controller 报错,忽略(记录即可)。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/src/modules/dictionary/dict-type.service.ts backend_nestjs/src/modules/dictionary/dict-type.service.spec.ts
git commit -m "feat(nestjs): 字典类型服务业务逻辑与单元测试"
```

---

### Task 4: DictDataService(TDD,spec 真实运行)

**Files:**
- Create: `backend_nestjs/src/modules/dictionary/dict-data.service.spec.ts`
- Create: `backend_nestjs/src/modules/dictionary/dict-data.service.ts`

**Interfaces:**
- Consumes: `PrismaService`(`this.prisma.dictData`)、Task 2 DTO。
- Produces:
  - `getDictDataList(query)` 分页(必填 dictType 筛选)
  - `getDictDataDetail(id)`(不存在抛 `NotFoundException`)
  - `createDictData(dto)` 创建
  - `updateDictData(id, dto)` 编辑
  - `deleteDictData(id)` 软删除
  - `getDictDataByType(dictType)` 读取(仅 `status=1` + 未删除,按 sort asc、createTime desc)

- [ ] **Step 1: 创建 dict-data.service.spec.ts**

```ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { DictDataService } from './dict-data.service';

const createPrisma = () => ({
  dictData: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
});

describe('DictDataService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: DictDataService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new DictDataService(prisma as unknown as PrismaService);
  });

  it('returns paginated data filtered by dictType and status', async () => {
    prisma.dictData.findMany.mockResolvedValue([
      { id: 1, dictType: 'sys_user_sex', label: '男', value: '1' },
    ]);
    prisma.dictData.count.mockResolvedValue(1);

    const result = await service.getDictDataList({
      dictType: 'sys_user_sex',
      pageNum: 1,
      pageSize: 10,
      status: 1,
    });

    expect(result.data.total).toBe(1);
    expect(prisma.dictData.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          dictType: 'sys_user_sex',
          deleteTime: null,
          status: 1,
        }),
      }),
    );
  });

  it('throws NotFoundException when data does not exist', async () => {
    prisma.dictData.findFirst.mockResolvedValue(null);

    await expect(service.getDictDataDetail(99)).rejects.toThrow(NotFoundException);
  });

  it('creates a dict data item', async () => {
    prisma.dictData.create.mockResolvedValue({ id: 1 });

    await service.createDictData({
      dictType: 'sys_user_sex',
      label: '男',
      value: '1',
    });

    expect(prisma.dictData.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          dictType: 'sys_user_sex',
          label: '男',
          value: '1',
          tag: 'info',
          status: 1,
        }),
      }),
    );
  });

  it('soft-deletes a dict data item', async () => {
    prisma.dictData.findFirst.mockResolvedValueOnce({ id: 1, label: '男' });
    prisma.dictData.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteDictData(1);

    expect(result.code).toBe(200);
    expect(prisma.dictData.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });

  it('reads only enabled data ordered by sort', async () => {
    prisma.dictData.findMany.mockResolvedValue([
      { id: 2, label: '女', value: '2', sort: 2 },
      { id: 1, label: '男', value: '1', sort: 1 },
    ]);

    const result = await service.getDictDataByType('sys_user_sex');

    expect(result.data).toHaveLength(2);
    expect(prisma.dictData.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { dictType: 'sys_user_sex', status: 1, deleteTime: null },
        orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
      }),
    );
  });

  it('throws BadRequestException when deleting a missing item', async () => {
    prisma.dictData.findFirst.mockResolvedValue(null);

    await expect(service.deleteDictData(99)).rejects.toThrow(BadRequestException);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd backend_nestjs
pnpm test -- src/modules/dictionary/dict-data.service.spec.ts
```

预期:FAIL,`Cannot find module './dict-data.service'`。

- [ ] **Step 3: 实现 dict-data.service.ts**

```ts
/**
 * @file dict-data.service.ts
 * @description 字典数据服务 - 处理字典数据的 CRUD 与按类型读取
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
import { CreateDictDataDto } from './dto/create-dict-data.dto';
import { DictDataListQueryDto } from './dto/dict-data-list-query.dto';
import { UpdateDictDataDto } from './dto/update-dict-data.dto';

/**
 * 字典数据服务
 */
@Injectable()
export class DictDataService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分页查询字典数据（按字典类型必填筛选）
   */
  async getDictDataList(query: DictDataListQueryDto) {
    const { dictType, pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.DictDataWhereInput = {
      dictType,
      deleteTime: null,
    };

    if (filters.label) where.label = { contains: filters.label };
    if (filters.value) where.value = { contains: filters.value };
    if (filters.status !== undefined) where.status = filters.status;

    const [list, total] = await Promise.all([
      this.prisma.dictData.findMany({
        where,
        orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.dictData.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 获取字典数据详情
   */
  async getDictDataDetail(id: number) {
    const dictData = await this.prisma.dictData.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictData) {
      throw new NotFoundException('字典数据不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: dictData,
    };
  }

  /**
   * 创建字典数据
   */
  async createDictData(createDictDataDto: CreateDictDataDto) {
    await this.prisma.dictData.create({
      data: {
        dictType: createDictDataDto.dictType,
        label: createDictDataDto.label,
        value: createDictDataDto.value,
        tag: createDictDataDto.tag ?? 'info',
        sort: createDictDataDto.sort ?? 0,
        status: createDictDataDto.status ?? 1,
      },
    });

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑字典数据
   */
  async updateDictData(id: number, updateDictDataDto: UpdateDictDataDto) {
    const dictData = await this.prisma.dictData.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictData) {
      throw new NotFoundException('字典数据不存在');
    }

    const updateData: Prisma.DictDataUpdateManyMutationInput = {};
    if (updateDictDataDto.dictType !== undefined)
      updateData.dictType = updateDictDataDto.dictType;
    if (updateDictDataDto.label !== undefined)
      updateData.label = updateDictDataDto.label;
    if (updateDictDataDto.value !== undefined)
      updateData.value = updateDictDataDto.value;
    if (updateDictDataDto.tag !== undefined)
      updateData.tag = updateDictDataDto.tag;
    if (updateDictDataDto.sort !== undefined)
      updateData.sort = updateDictDataDto.sort;
    if (updateDictDataDto.status !== undefined)
      updateData.status = updateDictDataDto.status;

    const result = await this.prisma.dictData.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新字典数据失败');
    }

    return {
      code: 200,
      message: '字典数据更新成功',
      data: null,
    };
  }

  /**
   * 删除字典数据（软删除）
   */
  async deleteDictData(id: number) {
    const dictData = await this.prisma.dictData.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictData) {
      throw new BadRequestException('该字典数据不存在');
    }

    const result = await this.prisma.dictData.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除字典数据失败');
    }

    return {
      code: 200,
      message: '字典数据删除成功',
      data: null,
    };
  }

  /**
   * 按字典类型读取启用状态的键值对（供下拉/标签）
   */
  async getDictDataByType(dictType: string) {
    const list = await this.prisma.dictData.findMany({
      where: { dictType, status: 1, deleteTime: null },
      orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
    });

    return {
      code: 200,
      message: 'success',
      data: list,
    };
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
cd backend_nestjs
pnpm test -- src/modules/dictionary/dict-data.service.spec.ts
```

预期:PASS,6 个用例全过。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs
pnpm type-check
```

预期:可能仍因旧 dictionary.service/controller 报错,忽略。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/src/modules/dictionary/dict-data.service.ts backend_nestjs/src/modules/dictionary/dict-data.service.spec.ts
git commit -m "feat(nestjs): 字典数据服务业务逻辑与单元测试"
```

---

### Task 5: DictType/DictData Controller、Module 重写与旧文件移除

**Files:**
- Create: `backend_nestjs/src/modules/dictionary/dict-type.controller.ts`
- Create: `backend_nestjs/src/modules/dictionary/dict-data.controller.ts`
- Modify: `backend_nestjs/src/modules/dictionary/dictionary.module.ts`
- Delete: `backend_nestjs/src/modules/dictionary/dictionary.controller.ts`
- Delete: `backend_nestjs/src/modules/dictionary/dictionary.service.ts`

**Interfaces:**
- Consumes: Task 3/4 的 Service 方法签名、Task 2 DTO。
- Produces:
  - 类型路由 `/api/system/dict-types`(`GET /`、`GET /:id`、`POST /`、`PUT /:id`、`DELETE /:id`)
  - 数据路由 `/api/system/dict-data`(`GET /`、`GET /:id`、`POST /`、`PUT /:id`、`DELETE /:id`、`GET /type/:dictType`)
  - DictionaryModule 注册两个 controller + 两个 service

- [ ] **Step 1: 创建 dict-type.controller.ts**

```ts
/**
 * @file dict-type.controller.ts
 * @description 字典类型控制器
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
import { CreateDictTypeDto } from './dto/create-dict-type.dto';
import { DictTypeListQueryDto } from './dto/dict-type-list-query.dto';
import { UpdateDictTypeDto } from './dto/update-dict-type.dto';
import { DictTypeService } from './dict-type.service';

/**
 * 字典类型控制器
 */
@ApiTags('字典类型')
@Controller('api/system/dict-types')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DictTypeController {
  constructor(private readonly dictTypeService: DictTypeService) {}

  @Get()
  @ApiOperation({ summary: '获取字典类型列表' })
  getDictTypeList(@Query() query: DictTypeListQueryDto) {
    return this.dictTypeService.getDictTypeList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取字典类型详情' })
  getDictTypeDetail(@Param('id') id: string) {
    return this.dictTypeService.getDictTypeDetail(Number(id));
  }

  @Post()
  @OperationLog('字典管理')
  @ApiOperation({ summary: '创建字典类型' })
  createDictType(@Body() createDictTypeDto: CreateDictTypeDto) {
    return this.dictTypeService.createDictType(createDictTypeDto);
  }

  @Put(':id')
  @OperationLog('字典管理')
  @ApiOperation({ summary: '编辑字典类型' })
  updateDictType(
    @Param('id') id: string,
    @Body() updateDictTypeDto: UpdateDictTypeDto,
  ) {
    return this.dictTypeService.updateDictType(Number(id), updateDictTypeDto);
  }

  @Delete(':id')
  @OperationLog('字典管理')
  @ApiOperation({ summary: '删除字典类型' })
  deleteDictType(@Param('id') id: string) {
    return this.dictTypeService.deleteDictType(Number(id));
  }
}
```

- [ ] **Step 2: 创建 dict-data.controller.ts**

```ts
/**
 * @file dict-data.controller.ts
 * @description 字典数据控制器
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
import { CreateDictDataDto } from './dto/create-dict-data.dto';
import { DictDataListQueryDto } from './dto/dict-data-list-query.dto';
import { UpdateDictDataDto } from './dto/update-dict-data.dto';
import { DictDataService } from './dict-data.service';

/**
 * 字典数据控制器
 */
@ApiTags('字典数据')
@Controller('api/system/dict-data')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DictDataController {
  constructor(private readonly dictDataService: DictDataService) {}

  /**
   * 按类型读取启用状态的键值对（供下拉/标签）
   */
  @Get('type/:dictType')
  @ApiOperation({ summary: '按类型获取启用状态的字典数据' })
  getDictDataByType(@Param('dictType') dictType: string) {
    return this.dictDataService.getDictDataByType(dictType);
  }

  @Get()
  @ApiOperation({ summary: '获取字典数据列表' })
  getDictDataList(@Query() query: DictDataListQueryDto) {
    return this.dictDataService.getDictDataList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取字典数据详情' })
  getDictDataDetail(@Param('id') id: string) {
    return this.dictDataService.getDictDataDetail(Number(id));
  }

  @Post()
  @OperationLog('字典管理')
  @ApiOperation({ summary: '创建字典数据' })
  createDictData(@Body() createDictDataDto: CreateDictDataDto) {
    return this.dictDataService.createDictData(createDictDataDto);
  }

  @Put(':id')
  @OperationLog('字典管理')
  @ApiOperation({ summary: '编辑字典数据' })
  updateDictData(
    @Param('id') id: string,
    @Body() updateDictDataDto: UpdateDictDataDto,
  ) {
    return this.dictDataService.updateDictData(Number(id), updateDictDataDto);
  }

  @Delete(':id')
  @OperationLog('字典管理')
  @ApiOperation({ summary: '删除字典数据' })
  deleteDictData(@Param('id') id: string) {
    return this.dictDataService.deleteDictData(Number(id));
  }
}
```

注意:数据 controller 中 `type/:dictType` 必须在 `:id` 之前声明(避免 `:id` 捕获 `type`)。

- [ ] **Step 3: 重写 dictionary.module.ts**

```ts
/**
 * @file dictionary.module.ts
 * @description 字典模块 - 字典类型与字典数据两级管理
 *
 * 【Prisma 访问说明】
 * PrismaModule 为全局模块，无需在此重复导入，依赖通过 PrismaService 注入。
 */

import { Module } from '@nestjs/common';
import { DictTypeController } from './dict-type.controller';
import { DictDataController } from './dict-data.controller';
import { DictTypeService } from './dict-type.service';
import { DictDataService } from './dict-data.service';

@Module({
  controllers: [DictTypeController, DictDataController],
  providers: [DictTypeService, DictDataService],
  exports: [DictTypeService, DictDataService],
})
export class DictionaryModule {}
```

- [ ] **Step 4: 删除旧 controller 与 service**

```bash
rm backend_nestjs/src/modules/dictionary/dictionary.controller.ts
rm backend_nestjs/src/modules/dictionary/dictionary.service.ts
```

- [ ] **Step 5: 后端整体检查与构建**

```bash
cd backend_nestjs
pnpm check
pnpm build
```

预期:两者 exit 0(0 errors)。此时旧的 `Prisma.Dictionary` 引用已全部清除,TypeScript 应恢复 0 errors。

- [ ] **Step 6: 运行全量测试确认无回归**

```bash
cd backend_nestjs
pnpm test
```

预期:exit 0,所有既有测试 + 新增 dict-type/dict-data spec 全部通过。

- [ ] **Step 7: Commit**

```bash
git add backend_nestjs/src/modules/dictionary
git commit -m "feat(nestjs): 字典类型与字典数据控制器并移除旧字典模块"
```

---

### Task 6: 前端类型与 API 封装

**Files:**
- Modify: `fronted_vite/src/api/interface/index.ts`
- Modify: `fronted_vite/src/api/modules/system.ts`

**Interfaces:**
- Consumes: 后端 `/api/system/dict-types` 与 `/api/system/dict-data`。
- Produces:
  - `DictType` 命名空间:`BaseDictType`、`QueryDictType`、`CreateDictType`、`UpdateDictType`、`DictTypeItem`
  - `DictData` 命名空间:`BaseDictData`、`QueryDictData`、`CreateDictData`、`UpdateDictData`、`DictDataItem`
  - API:`getDictTypeList`、`addDictType`、`editDictType`、`delDictType`、`getDictDataList`、`addDictData`、`editDictData`、`delDictData`、`getDictDataByType`
  - 移除旧 `Dictionary` 命名空间与旧字典 API

- [ ] **Step 1: interface/index.ts 移除旧 Dictionary 命名空间**

删除 `export namespace Dictionary { ... }` 整段。

- [ ] **Step 2: interface/index.ts 新增 DictType 与 DictData 命名空间**

在 `Dictionary` 原位置(Department 之后、Auth 之前)插入:

```ts
//字典类型模块
export namespace DictType {
  export interface BaseDictType {
    name: string;        // 类型名称
    dictType: string;    // 类型编码
    status: number;      // 状态：0=禁用 1=启用
    remark?: string;     // 备注
  }

  export interface QueryDictType extends ReqPage {
    name?: string;
    dictType?: string;
    status?: number;
    [key: string]: unknown;
  }

  export interface CreateDictType extends BaseDictType { }

  export interface UpdateDictType extends Partial<BaseDictType> {
    id: number;
  }

  export interface DictTypeItem extends BaseDictType {
    id: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}

//字典数据模块
export namespace DictData {
  export interface BaseDictData {
    dictType: string;    // 所属字典类型编码
    label: string;       // 显示文本
    value: string;       // 实际值
    tag: string;         // 标签类型
    sort: number;        // 排序
    status: number;      // 状态：0=禁用 1=启用
  }

  export interface QueryDictData extends ReqPage {
    dictType: string;    // 必填
    label?: string;
    value?: string;
    status?: number;
    [key: string]: unknown;
  }

  export interface CreateDictData extends BaseDictData { }

  export interface UpdateDictData extends Partial<BaseDictData> {
    id: number;
  }

  export interface DictDataItem extends BaseDictData {
    id: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}
```

- [ ] **Step 3: system.ts 移除旧字典 API**

删除 `getDictionaryList`、`addDictionary`、`editDictionary`、`delDictionary`、`getDictionaryByType` 五个函数。

- [ ] **Step 4: system.ts 新增字典 API**

顶部 import 中把 `Dictionary` 替换为 `DictType, DictData`:

```ts
import type { ResPage, Menu, SystemUser, Role, Auth, System, Department, Post, Notice, Config, DictType, DictData } from "@/api/interface/index";
```

文件末尾追加:

```ts
//字典类型列表
export const getDictTypeList = (params: DictType.QueryDictType) => {
  return http.get<ResPage<DictType.DictTypeItem>>(PORT1 + `/dict-types`, params);
};
//新增字典类型
export const addDictType = (data: DictType.CreateDictType) => {
  return http.post<void>(PORT1 + `/dict-types`, data);
};
//编辑字典类型
export const editDictType = (data: DictType.UpdateDictType) => {
  return http.put<void>(PORT1 + `/dict-types/${data.id}`, data);
};
//删除字典类型
export const delDictType = (id: number | string) => {
  return http.delete<void>(PORT1 + `/dict-types/${id}`);
};

//字典数据列表（按字典类型）
export const getDictDataList = (params: DictData.QueryDictData) => {
  return http.get<ResPage<DictData.DictDataItem>>(PORT1 + `/dict-data`, params);
};
//新增字典数据
export const addDictData = (data: DictData.CreateDictData) => {
  return http.post<void>(PORT1 + `/dict-data`, data);
};
//编辑字典数据
export const editDictData = (data: DictData.UpdateDictData) => {
  return http.put<void>(PORT1 + `/dict-data/${data.id}`, data);
};
//删除字典数据
export const delDictData = (id: number | string) => {
  return http.delete<void>(PORT1 + `/dict-data/${id}`);
};
//按类型读取启用状态的字典数据
export const getDictDataByType = (dictType: string) => {
  return http.get<DictData.DictDataItem[]>(PORT1 + `/dict-data/type/${dictType}`);
};
```

- [ ] **Step 5: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0。**注意**:可能报错——`dictManage/index.vue` 与 `DictDrawer.vue` 仍引用旧 `Dictionary` 命名空间与旧 API。若有 error,记录即可(Task 7 重写页面)。

- [ ] **Step 6: Commit**

```bash
git add fronted_vite/src/api
git commit -m "feat(frontend): 新增字典类型/数据 API 与类型并移除旧字典"
```

---

### Task 7: 前端字典双栏页面重写

**Files:**
- Rewrite: `fronted_vite/src/views/system/dictManage/index.vue`
- Create: `fronted_vite/src/views/system/dictManage/components/DictTypeDrawer.vue`
- Create: `fronted_vite/src/views/system/dictManage/components/DictDataDrawer.vue`
- Delete: `fronted_vite/src/views/system/dictManage/components/DictDrawer.vue`

**Interfaces:**
- Consumes: Task 6 的 DictType/DictData API 与类型、`useHandleData`、`ProTable`。
- Produces: 双栏字典页面组件 `dictManage`。

- [ ] **Step 1: 创建 DictTypeDrawer.vue**

```vue
<template>
  <el-drawer v-model="drawerVisible" :destroy-on-close="true" size="450px" :title="`${drawerProps.title}字典类型`">
    <el-form ref="ruleFormRef" label-width="110px" label-suffix=" :" :rules="rules" :disabled="drawerProps.isView"
      :model="drawerProps.row" :hide-required-asterisk="drawerProps.isView">
      <el-form-item label="类型名称" prop="name">
        <el-input v-model="drawerProps.row!.name" placeholder="请填写类型名称" clearable></el-input>
      </el-form-item>
      <el-form-item label="类型编码" prop="dictType">
        <el-input v-model="drawerProps.row!.dictType" placeholder="如 sys_user_sex" clearable></el-input>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-radio-group v-model="drawerProps.row!.status">
          <el-radio :value="1">启用</el-radio>
          <el-radio :value="0">禁用</el-radio>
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

<script setup lang="ts" name="DictTypeDrawer">
import { ref, reactive } from "vue";
import { ElMessage, type FormInstance } from "element-plus";
import type { DictType } from "@/api/interface";

const rules = reactive({
  name: [{ required: true, message: "请填写类型名称" }],
  dictType: [{ required: true, message: "请填写类型编码" }],
  status: [{ required: true, message: "请选择状态" }]
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<DictType.CreateDictType>;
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
        ElMessage.success({ message: `${drawerProps.value.title}字典类型成功！` });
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

- [ ] **Step 2: 创建 DictDataDrawer.vue**

```vue
<template>
  <el-drawer v-model="drawerVisible" :destroy-on-close="true" size="450px" :title="`${drawerProps.title}字典数据`">
    <el-form ref="ruleFormRef" label-width="110px" label-suffix=" :" :rules="rules" :disabled="drawerProps.isView"
      :model="drawerProps.row" :hide-required-asterisk="drawerProps.isView">
      <el-form-item label="字典类型" prop="dictType">
        <el-input v-model="drawerProps.row!.dictType" disabled></el-input>
      </el-form-item>
      <el-form-item label="显示文本" prop="label">
        <el-input v-model="drawerProps.row!.label" placeholder="请填写显示文本" clearable></el-input>
      </el-form-item>
      <el-form-item label="实际值" prop="value">
        <el-input v-model="drawerProps.row!.value" placeholder="请填写实际值" clearable></el-input>
      </el-form-item>
      <el-form-item label="标签类型" prop="tag">
        <el-select v-model="drawerProps.row!.tag" placeholder="请选择标签类型" clearable style="width: 100%">
          <el-option label="success" value="success">
            <el-tag type="success">success</el-tag>
          </el-option>
          <el-option label="info" value="info">
            <el-tag type="info">info</el-tag>
          </el-option>
          <el-option label="warning" value="warning">
            <el-tag type="warning">warning</el-tag>
          </el-option>
          <el-option label="danger" value="danger">
            <el-tag type="danger">danger</el-tag>
          </el-option>
        </el-select>
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input-number v-model="drawerProps.row!.sort" :min="0" placeholder="请输入排序" style="width: 100%"></el-input-number>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-radio-group v-model="drawerProps.row!.status">
          <el-radio :value="1">启用</el-radio>
          <el-radio :value="0">禁用</el-radio>
        </el-radio-group>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button v-show="!drawerProps.isView" type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="DictDataDrawer">
import { ref, reactive } from "vue";
import { ElMessage, type FormInstance } from "element-plus";
import type { DictData } from "@/api/interface";

const rules = reactive({
  label: [{ required: true, message: "请填写显示文本" }],
  value: [{ required: true, message: "请填写实际值" }],
  tag: [{ required: true, message: "请选择标签类型" }],
  status: [{ required: true, message: "请选择状态" }]
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<DictData.CreateDictData>;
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
        ElMessage.success({ message: `${drawerProps.value.title}字典数据成功！` });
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

- [ ] **Step 3: 重写 index.vue(双栏)**

```vue
<template>
  <div class="dict-page">
    <!-- 左侧：字典类型 -->
    <div class="dict-left card">
      <div class="dict-left-header">
        <span class="dict-title">字典类型</span>
        <el-button type="primary" :icon="CirclePlus" @click="openTypeDrawer('新增')">新增类型</el-button>
      </div>
      <div v-if="types.length === 0" class="dict-empty">暂无字典类型</div>
      <ul v-else class="dict-type-list">
        <li v-for="item in types" :key="item.id" class="dict-type-item"
          :class="{ active: selectedType?.id === item.id }" @click="selectType(item)">
          <span class="type-name">{{ item.name }}</span>
          <span class="type-code">{{ item.dictType }}</span>
          <span class="type-ops">
            <el-button type="primary" link :icon="EditPen" @click.stop="openTypeDrawer('编辑', item)"> </el-button>
            <el-button type="primary" link :icon="Delete" @click.stop="handleDelType(item)"> </el-button>
          </span>
        </li>
      </ul>
    </div>

    <!-- 右侧：选中类型的键值对 -->
    <div class="dict-right card">
      <ProTable ref="dataTableRef" :title="selectedType ? `${selectedType.name} - 键值对` : '键值对'"
        row-key="id" :columns="dataColumns" :requestApi="getDataList" :pagination="true">
        <template #tableHeader>
          <el-button v-if="selectedType" type="primary" :icon="CirclePlus"
            @click="openDataDrawer('新增')">新增键值对</el-button>
        </template>
        <template #tag="scope">
          <el-tag :type="getTagType(scope.row.tag)">{{ scope.row.tag }}</el-tag>
        </template>
        <template #status="scope">
          <el-tag :type="scope.row.status === 1 ? 'success' : 'danger'" size="small">
            {{ scope.row.status === 1 ? '启用' : '禁用' }}
          </el-tag>
        </template>
        <template #operation="scope">
          <el-button type="primary" link :icon="EditPen" @click="openDataDrawer('编辑', scope.row)"> 编辑 </el-button>
          <el-button type="primary" link :icon="Delete" @click="handleDelData(scope.row)"> 删除 </el-button>
        </template>
      </ProTable>
    </div>

    <DictTypeDrawer ref="typeDrawerRef" />
    <DictDataDrawer ref="dataDrawerRef" />
  </div>
</template>

<script setup lang="ts" name="dictManage">
import { ref, onMounted } from "vue";
import { Delete, EditPen, CirclePlus } from "@element-plus/icons-vue";
import ProTable from "@/components/ProTable/index.vue";
import {
  getDictTypeList, addDictType, editDictType, delDictType,
  getDictDataList, addDictData, editDictData, delDictData
} from '@/api/modules/system'
import { useHandleData } from "@/hooks/useHandleData";
import type { DictType, DictData } from "@/api/interface";
import type { ProTableInstance, ColumnProps, SearchParam } from "@/components/ProTable/interface";
import DictTypeDrawer from "@/views/system/dictManage/components/DictTypeDrawer.vue";
import DictDataDrawer from "@/views/system/dictManage/components/DictDataDrawer.vue";

const types = ref<DictType.DictTypeItem[]>([]);
const selectedType = ref<DictType.DictTypeItem | null>(null);
const dataTableRef = ref<ProTableInstance>();
const typeDrawerRef = ref<InstanceType<typeof DictTypeDrawer> | null>(null);
const dataDrawerRef = ref<InstanceType<typeof DictDataDrawer> | null>(null);

const loadTypes = async () => {
  const result = await getDictTypeList({ pageNum: 1, pageSize: 999 });
  types.value = result.data.list ?? [];
  if (types.value.length > 0) {
    selectType(types.value[0]);
  } else {
    selectedType.value = null;
  }
};

const selectType = (item: DictType.DictTypeItem) => {
  selectedType.value = item;
  dataTableRef.value?.getTableList?.();
};

const getDataList = (params: SearchParam) => {
  return getDictDataList({
    ...params,
    dictType: selectedType.value?.dictType || ''
  } as DictData.QueryDictData);
};

const openTypeDrawer = (title: string, row: Partial<DictType.DictTypeItem> = {}) => {
  const rowData = title === "编辑" ? row : { status: 1 };
  typeDrawerRef.value?.acceptParams({
    title,
    isView: title === "查看",
    row: rowData,
    api: title === "新增" ? addDictType : title === "编辑" ? editDictType : undefined,
    getTableList: loadTypes
  });
};

const handleDelType = async (row: Partial<DictType.DictTypeItem>) => {
  await useHandleData(delDictType, row.id, `删除【${row.name}】字典类型`);
  await loadTypes();
};

const openDataDrawer = (title: string, row: Partial<DictData.DictDataItem> = {}) => {
  const rowData = title === "编辑" ? row : { dictType: selectedType.value?.dictType || '', tag: "info", status: 1 };
  dataDrawerRef.value?.acceptParams({
    title,
    isView: title === "查看",
    row: rowData,
    api: title === "新增" ? addDictData : title === "编辑" ? editDictData : undefined,
    getTableList: () => dataTableRef.value?.getTableList?.()
  });
};

const handleDelData = async (row: Partial<DictData.DictDataItem>) => {
  await useHandleData(delDictData, row.id, `删除【${row.label}】字典数据`);
  dataTableRef.value?.getTableList?.();
};

const getTagType = (tag: string): "primary" | "success" | "info" | "warning" | "danger" => {
  const tagTypes: ("primary" | "success" | "info" | "warning" | "danger")[] = ["primary", "success", "info", "warning", "danger"];
  return tagTypes.includes(tag as never) ? (tag as never) : "info";
};

const dataColumns: ColumnProps<DictData.DictDataItem>[] = [
  { prop: "id", label: "ID" },
  { prop: "label", label: "显示文本", search: { el: "input" } },
  { prop: "value", label: "实际值", search: { el: "input" } },
  { prop: "tag", label: "标签类型" },
  { prop: "sort", label: "排序" },
  {
    prop: "status",
    label: "状态",
    search: { el: "select", props: { placeholder: "请选择状态" } },
    enum: [
      { label: "启用", value: 1 },
      { label: "禁用", value: 0 }
    ]
  },
  { prop: "operation", label: "操作", width: 160, fixed: "right" }
];

onMounted(loadTypes);
</script>

<style scoped lang="scss">
.dict-page {
  display: flex;
  gap: 16px;
  height: 100%;

  .dict-left {
    width: 320px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    padding: 16px;
    overflow-y: auto;

    .dict-left-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;

      .dict-title {
        font-size: 16px;
        font-weight: 600;
      }
    }

    .dict-empty {
      color: var(--el-text-color-secondary);
      text-align: center;
      padding: 24px 0;
    }

    .dict-type-list {
      margin: 0;
      padding: 0;
      list-style: none;

      .dict-type-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 8px;
        border-radius: 6px;
        cursor: pointer;
        transition: background-color 0.2s;

        &:hover {
          background-color: var(--el-fill-color-light);
        }

        &.active {
          background-color: var(--el-color-primary-light-9);
          color: var(--el-color-primary);
        }

        .type-name {
          font-weight: 500;
          white-space: nowrap;
        }

        .type-code {
          flex: 1;
          font-size: 12px;
          color: var(--el-text-color-secondary);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .type-ops {
          display: flex;
          gap: 4px;
        }
      }
    }
  }

  .dict-right {
    flex: 1;
    padding: 16px;
    min-width: 0;
  }
}
</style>
```

- [ ] **Step 4: 删除旧 DictDrawer.vue**

```bash
rm fronted_vite/src/views/system/dictManage/components/DictDrawer.vue
```

- [ ] **Step 5: 前端类型检查**

```bash
cd fronted_vite
pnpm check
```

预期:exit 0(0 errors)。此时旧的 `Dictionary` 引用已清除,应恢复 0 errors。

- [ ] **Step 6: Commit**

```bash
git add fronted_vite/src/views/system/dictManage
git commit -m "feat(frontend): 字典页面重构为类型+数据双栏"
```

---

### Task 8: 端到端冒烟验证与清理

**Files:**
- 无(仅运行与数据操作)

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

- [ ] **Step 3: 字典冒烟(Node 脚本,直签 admin token)**

1. `POST /api/system/dict-types` 创建类型 `{name:'用户性别', dictType:'sys_user_sex', status:1}`,预期 201;
2. 重复 dictType → 400 `字典类型编码已存在`;
3. `POST /api/system/dict-data` 创建该类型下多个键值对(男/1、女/2、未知/0),预期 201;
4. `GET /api/system/dict-data?dictType=sys_user_sex&pageNum=1&pageSize=10`,预期 3 条;
5. `GET /api/system/dict-data/type/sys_user_sex`,预期 3 条且按 sort 排序;
6. 将一个数据 status 置 0,`GET /type/` 不再包含;
7. `DELETE /api/system/dict-types/:id`(有数据)→ 400 `该字典类型下存在数据，不能删除`;
8. 删除类型下所有数据后 `DELETE /dict-types/:id` → 200;
9. 旧 `GET /api/system/dictionaries` → 404(不再存在)。

- [ ] **Step 4: 清理测试数据**

删除冒烟创建的字典类型与数据;清空操作日志(`DELETE /api/system/logs/operation`)。

- [ ] **Step 5: 停止后端**

```bash
Stop-Process -Id <PID> -Force
```

- [ ] **Step 6: 最终 commit**

```bash
git add -A
git commit -m "feat: 两级字典重构联调完成"
```

如无额外变更可跳过。

---

## Self-Review 记录

**1. Spec coverage:**
- DictType/DictData 模型 + 移除 Dictionary → Task 1 ✓
- 6 个新 DTO + 删 3 个旧 DTO → Task 2 ✓
- DictTypeService(CRUD/唯一/删除引用校验)→ Task 3 ✓
- DictDataService(CRUD/按类型读取)→ Task 4 ✓
- Controllers + Module 重写 + 删旧文件 → Task 5 ✓
- 前端类型/API(DictType/DictData,移除 Dictionary)→ Task 6 ✓
- 双栏页面 + 两个 Drawer → Task 7 ✓
- 冒烟验证 → Task 8 ✓
- 边界项(不做导入导出/缓存/外键/旧接口兼容)→ 设计即按此 ✓

**2. Placeholder scan:** 无 TBD/TODO;每步骤含具体代码/命令。

**3. Type consistency:**
- `dictType` 在 schema/DTO/Service/前端 DictType/DictData 命名空间一致 ✓
- `label`/`value`/`tag`/`sort`/`status` 在 DictData 各层一致 ✓
- API 函数名 `getDictTypeList/addDictType/editDictType/delDictType/getDictDataList/addDictData/editDictData/delDictData/getDictDataByType` 前后端一致 ✓
- Service 方法名 `getDictTypeList/getDictTypeDetail/createDictType/updateDictType/deleteDictType` 与 `getDictDataList/getDictDataDetail/createDictData/updateDictData/deleteDictData/getDictDataByType` 在 controller 调用处一致 ✓
- 数据 controller `type/:dictType` 路由在 `:id` 之前,避免捕获 ✓
- `dictType` 唯一校验含软删行(Config 先例一致)✓
