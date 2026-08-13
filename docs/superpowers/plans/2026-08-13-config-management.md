# 系统参数配置 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增系统参数配置模块:管理员维护系统级键值配置(CRUD + 内置防删除 + 类型校验),提供 `ConfigService.getValue(key)` 供业务代码读取。

**Architecture:** 后端新建独立 `src/modules/config/` 模块(复用岗位/通知公告模块模式),`prisma` 新增 `Config` 模型。管理端 `/api/system/configs` CRUD,Service 层提供 `getValue(key)` 按 `configType` 解析读取。前端新增参数设置页面 `views/system/configManage/` 并插入系统管理菜单。

**Tech Stack:** NestJS 11 + Prisma 7(MySQL)+ class-validator + Jest(已修复,可运行);Vue 3 + Element Plus + ProTable。

## Global Constraints

- 统一使用 `pnpm`,禁止 `npm`/`yarn`。
- 后端验证:`cd backend_nestjs && pnpm check`(tsc 0 errors)、`pnpm build`;schema 变更后 `pnpm prisma:push` + `pnpm prisma:generate`。
- 单元测试:`cd backend_nestjs && pnpm test -- <spec 相对路径>`(Jest 已修复可运行,spec 必须真实跑通)。
- 前端验证:`cd fronted_vite && pnpm check`、`pnpm build`。
- 软删除:查询必须带 `deleteTime: null` 过滤,删除用 `updateMany` 置 `deleteTime`。
- 所有 JSON 接口统一返回 `{ code, message, data }`;分页返回 `{ list, total, pageNum, pageSize }`。
- 前端 API 类型与后端 DTO/返回值必须同步更新。
- Controller 只处理路由/参数/认证/Swagger;业务逻辑放 Service。
- 写操作加 `@OperationLog('系统参数')`。
- `prisma/schema.prisma` 是唯一 schema 来源;生成客户端在 `src/generated/prisma/`(gitignore)。
- 提交信息 `<type>(<scope>): <subject>`,scope 用 `nestjs` / `frontend` / `docs`。
- 中文 JSDoc/注释说明业务语义。
- 配置类型 `configType`:`string` / `number` / `boolean` / `json`;状态 `status`:`0`=禁用 `1`=启用。
- `UpdateConfigDto` 手动声明全可选字段(无默认值),禁止用 `PartialType(CreateConfigDto)`(会继承默认值导致部分更新重置字段,见通知公告修复先例)。

---

### Task 1: Prisma 新增 Config 模型

**Files:**
- Modify: `backend_nestjs/prisma/schema.prisma`

**Interfaces:**
- Consumes: 现有 `@map`/`@@map` 约定。
- Produces: `Config` 模型(表 `config`)。后续所有任务依赖 Prisma 客户端包含该类型。

- [ ] **Step 1: 在 schema.prisma 末尾追加 Config 模型**

在 `Notice` 模型之后追加:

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

- [ ] **Step 2: 推送 schema 并重新生成客户端**

```bash
cd backend_nestjs
pnpm prisma:push
pnpm prisma:generate
```

预期:两命令 exit 0。

- [ ] **Step 3: 验证表已创建**

DBX 执行:`SHOW COLUMNS FROM config LIKE 'config_key';` 返回一行即成功。

- [ ] **Step 4: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0(0 errors,仅历史 warning)。

- [ ] **Step 5: Commit**

```bash
git add backend_nestjs/prisma/schema.prisma
git commit -m "feat(nestjs): 新增 Config 模型"
```

---

### Task 2: 系统参数 DTO

**Files:**
- Create: `backend_nestjs/src/modules/config/dto/create-config.dto.ts`
- Create: `backend_nestjs/src/modules/config/dto/update-config.dto.ts`
- Create: `backend_nestjs/src/modules/config/dto/config-list-query.dto.ts`

**Interfaces:**
- Consumes: 无。
- Produces:
  - `CreateConfigDto`:`name: string`、`configKey: string`、`configValue: string`、`configType?: string = 'string'`、`isBuiltin?: boolean = false`、`status?: number = 1`、`remark?: string`
  - `UpdateConfigDto`:全可选字段,无默认值(name?/configKey?/configValue?/configType?/isBuiltin?/status?/remark?)
  - `ConfigListQueryDto`:`pageNum? = 1`、`pageSize? = 10`、`name?`、`configKey?`、`configType?`、`status?`

- [ ] **Step 1: 创建 create-config.dto.ts**

```ts
/**
 * @file create-config.dto.ts
 * @description 创建系统参数 DTO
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
 * 创建系统参数
 */
export class CreateConfigDto {
  @ApiProperty({ description: '配置名称' })
  @IsString()
  @IsNotEmpty({ message: '配置名称不能为空' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ description: '配置键（唯一，供代码读取）' })
  @IsString()
  @IsNotEmpty({ message: '配置键不能为空' })
  @MaxLength(100)
  configKey: string;

  @ApiProperty({ description: '配置值（按 configType 存储文本）' })
  @IsString()
  @IsNotEmpty({ message: '配置值不能为空' })
  configValue: string;

  @ApiPropertyOptional({
    description: '类型：string=字符串 number=数字 boolean=布尔 json=JSON',
    default: 'string',
  })
  @IsOptional()
  @IsString()
  @IsIn(['string', 'number', 'boolean', 'json'])
  configType?: string = 'string';

  @ApiPropertyOptional({ description: '是否内置', default: false })
  @IsOptional()
  @IsBoolean()
  isBuiltin?: boolean = false;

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

- [ ] **Step 2: 创建 update-config.dto.ts**(手动声明,无默认值)

```ts
/**
 * @file update-config.dto.ts
 * @description 编辑系统参数 DTO
 *
 * 注意：不能直接使用 PartialType(CreateConfigDto)，因为 CreateConfigDto 的
 * configType/isBuiltin/status 带默认值，PartialType 会继承默认值导致部分更新时
 * 未传字段被重置。此处手动声明为纯可选字段（无默认值）。
 */
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 编辑系统参数
 */
export class UpdateConfigDto {
  @ApiPropertyOptional({ description: '配置名称' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ description: '配置键（唯一，内置项不允许修改）' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  configKey?: string;

  @ApiPropertyOptional({ description: '配置值' })
  @IsOptional()
  @IsString()
  configValue?: string;

  @ApiPropertyOptional({
    description: '类型：string=字符串 number=数字 boolean=布尔 json=JSON',
  })
  @IsOptional()
  @IsString()
  @IsIn(['string', 'number', 'boolean', 'json'])
  configType?: string;

  @ApiPropertyOptional({ description: '是否内置（不允许修改）' })
  @IsOptional()
  @IsBoolean()
  isBuiltin?: boolean;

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

- [ ] **Step 3: 创建 config-list-query.dto.ts**

```ts
/**
 * @file config-list-query.dto.ts
 * @description 系统参数列表查询 DTO
 */
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 系统参数列表查询参数
 */
export class ConfigListQueryDto {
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

  @ApiPropertyOptional({ description: '配置名称' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: '配置键' })
  @IsOptional()
  @IsString()
  configKey?: string;

  @ApiPropertyOptional({ description: '配置类型' })
  @IsOptional()
  @IsString()
  configType?: string;

  @ApiPropertyOptional({ description: '状态' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  status?: number;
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
git add backend_nestjs/src/modules/config/dto
git commit -m "feat(nestjs): 新增系统参数 DTO"
```

---

### Task 3: ConfigService 业务逻辑(TDD,spec 真实运行)

**Files:**
- Create: `backend_nestjs/src/modules/config/config.service.spec.ts`
- Create: `backend_nestjs/src/modules/config/config.service.ts`

**Interfaces:**
- Consumes: `PrismaService`(`this.prisma.config`)、Task 2 DTO。
- Produces:
  - `getConfigList(query: ConfigListQueryDto)` 管理端分页
  - `getConfigDetail(id: number)` 详情(不存在抛 `NotFoundException`)
  - `createConfig(dto: CreateConfigDto)`(configKey 唯一校验;校验 configValue 与 configType 匹配)
  - `updateConfig(id: number, dto: UpdateConfigDto)`(configKey 唯一校验排除自身;内置项不允许修改 configKey/isBuiltin;校验 configValue 与 configType 匹配)
  - `deleteConfig(id: number)`(内置项抛 `BadRequestException('内置参数不可删除')`;软删除)
  - `getValue(configKey: string): Promise<string | number | boolean | object | null>`(仅启用+未删除,按 configType 解析;禁用/删除/不存在返回 null)
  - 私有 `assertValueMatchesType(value, type)`(number:非 NaN;boolean:true/false/1/0;json:JSON.parse 成功;string:任意)

- [ ] **Step 1: 编写 config.service.spec.ts(先跑失败,再实现)**

```ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { ConfigService } from './config.service';

const createPrisma = () => ({
  config: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
});

describe('ConfigService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: ConfigService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new ConfigService(prisma as unknown as PrismaService);
  });

  it('returns paginated configs filtered by name and type', async () => {
    prisma.config.findMany.mockResolvedValue([
      { id: 1, name: '系统名称', configKey: 'sys_name', configType: 'string' },
    ]);
    prisma.config.count.mockResolvedValue(1);

    const result = await service.getConfigList({
      pageNum: 1,
      pageSize: 10,
      name: '系统',
      configType: 'string',
    });

    expect(result.data.total).toBe(1);
    expect(prisma.config.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          name: { contains: '系统' },
          configType: 'string',
        }),
      }),
    );
  });

  it('throws NotFoundException when config does not exist', async () => {
    prisma.config.findFirst.mockResolvedValue(null);

    await expect(service.getConfigDetail(99)).rejects.toThrow(NotFoundException);
  });

  it('rejects creating a config with duplicate key', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({ id: 2, configKey: 'sys_name' });

    await expect(
      service.createConfig({ name: '系统名称', configKey: 'sys_name', configValue: 'x' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.config.create).not.toHaveBeenCalled();
  });

  it('rejects creating a number-type config with non-numeric value', async () => {
    prisma.config.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.createConfig({
        name: '超时',
        configKey: 'timeout',
        configValue: 'abc',
        configType: 'number',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a config when key is unique and value matches type', async () => {
    prisma.config.findFirst.mockResolvedValueOnce(null);
    prisma.config.create.mockResolvedValue({ id: 1 });

    await service.createConfig({
      name: '系统名称',
      configKey: 'sys_name',
      configValue: '后台管理系统',
      configType: 'string',
    });

    expect(prisma.config.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          configKey: 'sys_name',
          configType: 'string',
          status: 1,
        }),
      }),
    );
  });

  it('rejects deleting a builtin config', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '内置配置',
      isBuiltin: true,
    });

    await expect(service.deleteConfig(1)).rejects.toThrow(BadRequestException);
    expect(prisma.config.updateMany).not.toHaveBeenCalled();
  });

  it('soft-deletes a non-builtin config', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '自定义配置',
      isBuiltin: false,
    });
    prisma.config.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteConfig(1);

    expect(result.code).toBe(200);
    expect(prisma.config.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });

  it('reads a string value via getValue', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      configKey: 'sys_name',
      configValue: '后台管理系统',
      configType: 'string',
      status: 1,
    });

    const value = await service.getValue('sys_name');
    expect(value).toBe('后台管理系统');
  });

  it('reads a number value via getValue', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      configKey: 'timeout',
      configValue: '30',
      configType: 'number',
      status: 1,
    });

    const value = await service.getValue('timeout');
    expect(value).toBe(30);
  });

  it('reads a boolean value via getValue', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      configKey: 'debug',
      configValue: 'true',
      configType: 'boolean',
      status: 1,
    });

    const value = await service.getValue('debug');
    expect(value).toBe(true);
  });

  it('reads a json value via getValue', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      configKey: 'theme',
      configValue: '{"color":"#fff"}',
      configType: 'json',
      status: 1,
    });

    const value = await service.getValue('theme');
    expect(value).toEqual({ color: '#fff' });
  });

  it('returns null for disabled or deleted config', async () => {
    prisma.config.findFirst.mockResolvedValueOnce(null);

    const value = await service.getValue('missing');
    expect(value).toBeNull();
  });

  it('rejects editing builtin configKey', async () => {
    prisma.config.findFirst
      .mockResolvedValueOnce({ id: 1, configKey: 'sys_name', isBuiltin: true })
      .mockResolvedValueOnce(null);

    await expect(
      service.updateConfig(1, { configKey: 'new_key' }),
    ).rejects.toThrow(BadRequestException);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd backend_nestjs
pnpm test -- src/modules/config/config.service.spec.ts
```

预期:FAIL,`Cannot find module './config.service'`。

- [ ] **Step 3: 实现 config.service.ts**

```ts
/**
 * @file config.service.ts
 * @description 系统参数服务 - 处理系统级键值配置的 CRUD 与读取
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
import { CreateConfigDto } from './dto/create-config.dto';
import { ConfigListQueryDto } from './dto/config-list-query.dto';
import { UpdateConfigDto } from './dto/update-config.dto';

/** 允许的配置类型 */
const CONFIG_TYPES = ['string', 'number', 'boolean', 'json'] as const;

/**
 * 系统参数服务
 */
@Injectable()
export class ConfigService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 管理端分页查询配置列表
   */
  async getConfigList(query: ConfigListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.ConfigWhereInput = { deleteTime: null };

    if (filters.name) where.name = { contains: filters.name };
    if (filters.configKey) where.configKey = { contains: filters.configKey };
    if (filters.configType) where.configType = filters.configType;
    if (filters.status !== undefined) where.status = filters.status;

    const [list, total] = await Promise.all([
      this.prisma.config.findMany({
        where,
        orderBy: { createTime: 'desc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.config.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 获取配置详情
   */
  async getConfigDetail(id: number) {
    const config = await this.prisma.config.findFirst({
      where: { id, deleteTime: null },
    });

    if (!config) {
      throw new NotFoundException('配置不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: config,
    };
  }

  /**
   * 创建配置
   */
  async createConfig(createConfigDto: CreateConfigDto) {
    await this.assertKeyAvailable(createConfigDto.configKey);
    this.assertValueMatchesType(
      createConfigDto.configValue,
      createConfigDto.configType ?? 'string',
    );

    await this.prisma.config.create({
      data: {
        name: createConfigDto.name,
        configKey: createConfigDto.configKey,
        configValue: createConfigDto.configValue,
        configType: createConfigDto.configType ?? 'string',
        isBuiltin: createConfigDto.isBuiltin ?? false,
        status: createConfigDto.status ?? 1,
        remark: createConfigDto.remark ?? null,
      },
    });

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑配置
   */
  async updateConfig(id: number, updateConfigDto: UpdateConfigDto) {
    const config = await this.prisma.config.findFirst({
      where: { id, deleteTime: null },
    });

    if (!config) {
      throw new NotFoundException('配置不存在');
    }

    // 内置项不允许修改配置键与内置标记
    if (config.isBuiltin) {
      if (
        updateConfigDto.configKey !== undefined &&
        updateConfigDto.configKey !== config.configKey
      ) {
        throw new BadRequestException('内置参数不允许修改配置键');
      }
      if (
        updateConfigDto.isBuiltin !== undefined &&
        updateConfigDto.isBuiltin !== config.isBuiltin
      ) {
        throw new BadRequestException('内置参数不允许修改内置标记');
      }
    }

    if (
      updateConfigDto.configKey !== undefined &&
      updateConfigDto.configKey !== config.configKey
    ) {
      await this.assertKeyAvailable(updateConfigDto.configKey, id);
    }

    // 若更新了值或类型，校验值匹配类型
    if (
      updateConfigDto.configValue !== undefined &&
      updateConfigDto.configType !== undefined
    ) {
      this.assertValueMatchesType(
        updateConfigDto.configValue,
        updateConfigDto.configType,
      );
    }

    const updateData: Prisma.ConfigUpdateManyMutationInput = {};
    if (updateConfigDto.name !== undefined)
      updateData.name = updateConfigDto.name;
    if (updateConfigDto.configKey !== undefined)
      updateData.configKey = updateConfigDto.configKey;
    if (updateConfigDto.configValue !== undefined)
      updateData.configValue = updateConfigDto.configValue;
    if (updateConfigDto.configType !== undefined)
      updateData.configType = updateConfigDto.configType;
    if (updateConfigDto.isBuiltin !== undefined)
      updateData.isBuiltin = updateConfigDto.isBuiltin;
    if (updateConfigDto.status !== undefined)
      updateData.status = updateConfigDto.status;
    if (updateConfigDto.remark !== undefined)
      updateData.remark = updateConfigDto.remark || null;

    const result = await this.prisma.config.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新配置失败');
    }

    return {
      code: 200,
      message: '配置更新成功',
      data: null,
    };
  }

  /**
   * 删除配置（软删除）
   */
  async deleteConfig(id: number) {
    const config = await this.prisma.config.findFirst({
      where: { id, deleteTime: null },
    });

    if (!config) {
      throw new BadRequestException('该配置不存在');
    }

    if (config.isBuiltin) {
      throw new BadRequestException('内置参数不可删除');
    }

    const result = await this.prisma.config.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除配置失败');
    }

    return {
      code: 200,
      message: '配置删除成功',
      data: null,
    };
  }

  /**
   * 按配置键读取配置值（供业务代码使用）
   *
   * 仅返回启用（status=1）且未删除的配置；禁用/删除/不存在返回 null。
   * 返回值按 configType 解析：string/number/boolean/json。
   */
  async getValue(
    configKey: string,
  ): Promise<string | number | boolean | object | null> {
    const config = await this.prisma.config.findFirst({
      where: { configKey, status: 1, deleteTime: null },
    });

    if (!config) {
      return null;
    }

    return this.parseValue(config.configValue, config.configType);
  }

  /**
   * 校验配置值是否匹配类型
   */
  private assertValueMatchesType(value: string, type: string) {
    if (!CONFIG_TYPES.includes(type as (typeof CONFIG_TYPES)[number])) {
      throw new BadRequestException('不支持的配置类型');
    }

    if (type === 'number' && Number.isNaN(Number(value))) {
      throw new BadRequestException('配置值必须是数字');
    }

    if (type === 'boolean' && !['true', 'false', '1', '0'].includes(value)) {
      throw new BadRequestException('配置值必须是 true/false 或 1/0');
    }

    if (type === 'json') {
      try {
        JSON.parse(value);
      } catch {
        throw new BadRequestException('配置值必须是合法的 JSON');
      }
    }
  }

  /**
   * 按类型解析配置值
   */
  private parseValue(
    value: string,
    type: string,
  ): string | number | boolean | object {
    switch (type) {
      case 'number':
        return Number(value);
      case 'boolean':
        return value === 'true' || value === '1';
      case 'json':
        return JSON.parse(value) as object;
      default:
        return value;
    }
  }

  /**
   * 校验配置键唯一
   */
  private async assertKeyAvailable(configKey: string, excludeId?: number) {
    const existing = await this.prisma.config.findFirst({
      where: { configKey, deleteTime: null },
    });

    if (existing && existing.id !== excludeId) {
      throw new BadRequestException('配置键已存在');
    }
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
cd backend_nestjs
pnpm test -- src/modules/config/config.service.spec.ts
```

预期:PASS,12 个用例全过。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs
pnpm check
```

预期:exit 0(0 errors)。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/src/modules/config/config.service.ts backend_nestjs/src/modules/config/config.service.spec.ts
git commit -m "feat(nestjs): 系统参数服务业务逻辑与单元测试"
```

---

### Task 4: ConfigController、ConfigModule 与注册

**Files:**
- Create: `backend_nestjs/src/modules/config/config.controller.ts`
- Create: `backend_nestjs/src/modules/config/config.module.ts`
- Modify: `backend_nestjs/src/app.module.ts`

**Interfaces:**
- Consumes: Task 3 的 `ConfigService` 方法签名、Task 2 DTO。
- Produces: 路由 `/api/system/configs`(`GET /`、`GET /:id`、`POST /`、`PUT /:id`、`DELETE /:id`);ConfigModule 注册进 AppModule 并 `exports: [ConfigService]`(供其他模块按 key 读取配置)。

- [ ] **Step 1: 创建 config.controller.ts**

```ts
/**
 * @file config.controller.ts
 * @description 系统参数控制器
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
import { ConfigService } from './config.service';
import { CreateConfigDto } from './dto/create-config.dto';
import { ConfigListQueryDto } from './dto/config-list-query.dto';
import { UpdateConfigDto } from './dto/update-config.dto';

/**
 * 系统参数控制器
 */
@ApiTags('系统参数')
@Controller('api/system/configs')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ConfigController {
  constructor(private readonly configService: ConfigService) {}

  @Get()
  @ApiOperation({ summary: '获取配置列表' })
  getConfigList(@Query() query: ConfigListQueryDto) {
    return this.configService.getConfigList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取配置详情' })
  getConfigDetail(@Param('id') id: string) {
    return this.configService.getConfigDetail(Number(id));
  }

  @Post()
  @OperationLog('系统参数')
  @ApiOperation({ summary: '创建配置' })
  createConfig(@Body() createConfigDto: CreateConfigDto) {
    return this.configService.createConfig(createConfigDto);
  }

  @Put(':id')
  @OperationLog('系统参数')
  @ApiOperation({ summary: '编辑配置' })
  updateConfig(
    @Param('id') id: string,
    @Body() updateConfigDto: UpdateConfigDto,
  ) {
    return this.configService.updateConfig(Number(id), updateConfigDto);
  }

  @Delete(':id')
  @OperationLog('系统参数')
  @ApiOperation({ summary: '删除配置' })
  deleteConfig(@Param('id') id: string) {
    return this.configService.deleteConfig(Number(id));
  }
}
```

- [ ] **Step 2: 创建 config.module.ts**

```ts
/**
 * @file config.module.ts
 * @description 系统参数模块定义
 */
import { Module } from '@nestjs/common';
import { ConfigController } from './config.controller';
import { ConfigService } from './config.service';

@Module({
  controllers: [ConfigController],
  providers: [ConfigService],
  exports: [ConfigService],
})
export class ConfigModule {}
```

- [ ] **Step 3: 在 app.module.ts 注册 ConfigModule**

import 区(NoticeModule 之后):

```ts
import { ConfigModule } from './modules/config/config.module';
```

imports 数组内(NoticeModule 之后):

```ts
    ConfigModule, // 系统参数模块：系统级键值配置管理
```

- [ ] **Step 4: 后端整体检查与构建**

```bash
cd backend_nestjs
pnpm check
pnpm build
```

预期:两者 exit 0。

- [ ] **Step 5: 运行全量测试确认无回归**

```bash
cd backend_nestjs
pnpm test
```

预期:exit 0,所有既有测试 + config spec 全部通过。

- [ ] **Step 6: Commit**

```bash
git add backend_nestjs/src/modules/config/config.controller.ts backend_nestjs/src/modules/config/config.module.ts backend_nestjs/src/app.module.ts
git commit -m "feat(nestjs): 系统参数控制器与模块注册"
```

---

### Task 5: 前端类型与 API 封装

**Files:**
- Modify: `fronted_vite/src/api/interface/index.ts`
- Modify: `fronted_vite/src/api/modules/system.ts`

**Interfaces:**
- Consumes: 后端 `/api/system/configs`。
- Produces:
  - `Config` 命名空间:`BaseConfig`、`QueryConfig`、`CreateConfig`、`UpdateConfig`、`ConfigItem`
  - API:`getConfigList`、`addConfig`、`editConfig`、`delConfig`

- [ ] **Step 1: interface/index.ts 新增 Config 命名空间**

在 `Notice` 命名空间之后、`Auth` 之前插入:

```ts
//系统参数配置模块
export namespace Config {
  export interface BaseConfig {
    name: string;          // 配置名称
    configKey: string;     // 配置键
    configValue: string;   // 配置值
    configType: string;    // 类型：string/number/boolean/json
    isBuiltin: boolean;    // 是否内置
    status: number;        // 状态：0=禁用 1=启用
    remark?: string;       // 备注
  }

  export interface QueryConfig extends ReqPage {
    name?: string;
    configKey?: string;
    configType?: string;
    status?: number;
    [key: string]: unknown;
  }

  export interface CreateConfig extends BaseConfig { }

  export interface UpdateConfig extends Partial<BaseConfig> {
    id: number;
  }

  export interface ConfigItem extends BaseConfig {
    id: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}
```

- [ ] **Step 2: system.ts 新增配置 API**

顶部 import 补充 `Config`:

```ts
import type { ResPage, Menu, SystemUser, Role, Auth, System, Dictionary, Department, Post, Notice, Config } from "@/api/interface/index";
```

文件末尾追加:

```ts
//系统参数列表
export const getConfigList = (params: Config.QueryConfig) => {
  return http.get<ResPage<Config.ConfigItem>>(PORT1 + `/configs`, params);
};
//新增配置
export const addConfig = (data: Config.CreateConfig) => {
  return http.post<void>(PORT1 + `/configs`, data);
};
//编辑配置
export const editConfig = (data: Config.UpdateConfig) => {
  return http.put<void>(PORT1 + `/configs/${data.id}`, data);
};
//删除配置
export const delConfig = (id: number | string) => {
  return http.delete<void>(PORT1 + `/configs/${id}`);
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
git commit -m "feat(frontend): 新增系统参数 API 与类型"
```

---

### Task 6: 管理端参数设置页面

**Files:**
- Create: `fronted_vite/src/views/system/configManage/index.vue`
- Create: `fronted_vite/src/views/system/configManage/components/ConfigDrawer.vue`

**Interfaces:**
- Consumes: Task 5 的 Config API 与类型、`useHandleData`、`ProTable`。
- Produces: 页面组件 `configManage`,供菜单 `component: '/system/configManage/index'` 动态加载。

- [ ] **Step 1: 创建 ConfigDrawer.vue**

```vue
<template>
  <el-drawer v-model="drawerVisible" :destroy-on-close="true" size="550px" :title="`${drawerProps.title}配置`">
    <el-form ref="ruleFormRef" label-width="100px" label-suffix=" :" :rules="rules" :disabled="drawerProps.isView"
      :model="drawerProps.row" :hide-required-asterisk="drawerProps.isView">
      <el-form-item label="配置名称" prop="name">
        <el-input v-model="drawerProps.row!.name" placeholder="请填写配置名称" clearable></el-input>
      </el-form-item>
      <el-form-item label="配置键" prop="configKey">
        <el-input v-model="drawerProps.row!.configKey" placeholder="请填写配置键" clearable
          :disabled="drawerProps.row!.isBuiltin" />
      </el-form-item>
      <el-form-item label="配置值" prop="configValue">
        <el-input v-model="drawerProps.row!.configValue" placeholder="请填写配置值" clearable></el-input>
      </el-form-item>
      <el-form-item label="类型" prop="configType">
        <el-select v-model="drawerProps.row!.configType" placeholder="请选择类型" style="width: 100%">
          <el-option label="字符串" value="string" />
          <el-option label="数字" value="number" />
          <el-option label="布尔" value="boolean" />
          <el-option label="JSON" value="json" />
        </el-select>
      </el-form-item>
      <el-form-item label="内置" prop="isBuiltin">
        <el-switch v-model="drawerProps.row!.isBuiltin!" :disabled="drawerProps.title === '编辑'" />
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

<script setup lang="ts" name="ConfigDrawer">
import { ref, reactive } from "vue";
import { ElMessage, type FormInstance } from "element-plus";
import type { Config } from "@/api/interface";

const rules = reactive({
  name: [{ required: true, message: "请填写配置名称" }],
  configKey: [{ required: true, message: "请填写配置键" }],
  configValue: [{ required: true, message: "请填写配置值" }],
  configType: [{ required: true, message: "请选择类型" }],
  status: [{ required: true, message: "请选择状态" }]
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<Config.CreateConfig>;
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
        ElMessage.success({ message: `${drawerProps.value.title}配置成功！` });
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
    <ProTable ref="proTable" title="参数设置" row-key="id" :columns="columns" :requestApi="getConfigList" :pagination="true">
      <template #tableHeader>
        <el-button type="primary" :icon="CirclePlus" @click="openDrawer('新增')">新增配置 </el-button>
      </template>
      <template #configType="scope">
        <el-tag size="small">{{ getTypeText(scope.row.configType) }}</el-tag>
      </template>
      <template #isBuiltin="scope">
        <el-tag :type="scope.row.isBuiltin ? 'warning' : 'info'" size="small">
          {{ scope.row.isBuiltin ? '内置' : '自定义' }}
        </el-tag>
      </template>
      <template #status="scope">
        <el-tag :type="scope.row.status === 1 ? 'success' : 'danger'" size="small">
          {{ scope.row.status === 1 ? '启用' : '禁用' }}
        </el-tag>
      </template>
      <template #operation="scope">
        <el-button type="primary" link :icon="EditPen" @click="openDrawer('编辑', scope.row)"> 编辑 </el-button>
        <el-button type="primary" link :icon="Delete" :disabled="scope.row.isBuiltin"
          @click="handleDelConfig(scope.row)"> 删除 </el-button>
      </template>
    </ProTable>
    <ConfigDrawer ref="drawerRef" />
  </div>
</template>

<script setup lang="ts" name="configManage">
import { ref } from "vue";
import { Delete, EditPen, CirclePlus } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { getConfigList, addConfig, editConfig, delConfig } from '@/api/modules/system'
import { useHandleData } from "@/hooks/useHandleData";
import type { Config } from "@/api/interface";
import type { ProTableInstance, ColumnProps } from "@/components/ProTable/interface";
import ConfigDrawer from "@/views/system/configManage/components/ConfigDrawer.vue";

const proTable = ref<ProTableInstance>();

const getTypeText = (type: string): string => {
  const map: Record<string, string> = {
    string: "字符串",
    number: "数字",
    boolean: "布尔",
    json: "JSON"
  };
  return map[type] ?? type;
};

const columns: ColumnProps<Config.ConfigItem>[] = [
  { prop: "id", label: "ID" },
  { prop: "name", label: "配置名称", minWidth: 140, search: { el: "input" } },
  { prop: "configKey", label: "配置键", minWidth: 160, search: { el: "input" } },
  { prop: "configValue", label: "配置值", minWidth: 180 },
  {
    prop: "configType",
    label: "类型",
    width: 100,
    search: { el: "select", props: { placeholder: "请选择类型" } },
    enum: [
      { label: "字符串", value: "string" },
      { label: "数字", value: "number" },
      { label: "布尔", value: "boolean" },
      { label: "JSON", value: "json" }
    ]
  },
  { prop: "isBuiltin", label: "内置", width: 90 },
  {
    prop: "status",
    label: "状态",
    width: 90,
    search: { el: "select", props: { placeholder: "请选择状态" } },
    enum: [
      { label: "启用", value: 1 },
      { label: "禁用", value: 0 }
    ]
  },
  { prop: "remark", label: "备注", minWidth: 140 },
  { prop: "createTime", label: "创建时间", width: 170 },
  { prop: "operation", label: "操作", width: 160, fixed: "right" }
];

const drawerRef = ref<InstanceType<typeof ConfigDrawer> | null>(null);

const openDrawer = (title: string, row: Partial<Config.ConfigItem> = {}) => {
  const rowData = title === "编辑" ? row : { configType: "string", isBuiltin: false, status: 1 };
  const params = {
    title,
    isView: title === "查看",
    row: rowData,
    api: title === "新增" ? addConfig : title === "编辑" ? editConfig : undefined,
    getTableList: proTable.value?.getTableList
  };
  drawerRef.value?.acceptParams(params);
};

const handleDelConfig = async (row: Partial<Config.ConfigItem>) => {
  if (row.isBuiltin) {
    ElMessage.warning("内置参数不可删除");
    return;
  }
  await useHandleData(delConfig, row.id, `删除【${row.name}】配置`);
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
git add fronted_vite/src/views/system/configManage
git commit -m "feat(frontend): 新增参数设置管理页面"
```

---

### Task 7: 菜单数据

**Files:**
- Modify: 数据库 `menu`、`role` 表(通过 DBX SQL 执行)

**Interfaces:**
- Consumes: 现有菜单树(系统管理 id=60)、admin 角色 id=1。
- Produces: 新菜单行(path `/system/configManage`),admin 角色 useMenus 追加该 id。

- [ ] **Step 1: 用 DBX 插入参数设置菜单**

```sql
INSERT INTO menu (`index`, parentId, type, path, name, nameZH, component, meta, status, update_time) VALUES
(0, 60, 1, '/system/configManage', 'configManage', '参数设置', '/system/configManage/index', '{"icon": "Setting", "title": "参数设置", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}', 1, NOW(6));
```

- [ ] **Step 2: 查询新菜单 id 并追加 admin 角色**

```sql
SELECT id FROM menu WHERE path = '/system/configManage' AND delete_time IS NULL;
```

将返回的 id 记为 `<configMenuId>`,执行:

```sql
UPDATE role SET useMenus = CONCAT(useMenus, ',<configMenuId>'), update_time = NOW(6) WHERE id = 1;
```

- [ ] **Step 3: 验证菜单接口返回新菜单**

启动后端后,直签 admin token 请求 `GET /api/system/menus/current`,确认系统管理子项含 `/system/configManage`。

---

### Task 8: 端到端冒烟验证与清理

**Files:**
- 无(仅运行与数据操作)

**Interfaces:**
- Consumes: Task 1-7 全部产物。

- [ ] **Step 1: 前后端构建**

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

- [ ] **Step 3: 配置 CRUD 冒烟(Node 脚本,直签 admin token)**

1. `POST /api/system/configs` 创建 `{name:'系统名称', configKey:'sys_name', configValue:'后台管理系统', configType:'string', status:1}`,预期 201;
2. 重复 `configKey` 创建 → 400 `配置键已存在`;
3. `POST` 创建 number 类型但值非数字 → 400;json 类型非法 JSON → 400;
4. `GET /api/system/configs?pageNum=1&pageSize=10`,预期列表含配置;
5. `PUT /api/system/configs/:id` 改值 → 200;
6. 将一条配置 `isBuiltin=true`,`DELETE` → 400 `内置参数不可删除`;非内置删除 → 200;
7. 内置项 `PUT` 尝试改 `configKey` → 400 `内置参数不允许修改配置键`;
8. `GET /:id` 详情正常;
9. 软删除后列表不可见。

- [ ] **Step 4: 清理测试数据**

删除冒烟创建的配置;清空操作日志(`DELETE /api/system/logs/operation`)。

- [ ] **Step 5: 停止后端**

```bash
Stop-Process -Id <PID> -Force
```

- [ ] **Step 6: 最终 commit**

```bash
git add -A
git commit -m "feat: 系统参数配置模块联调完成"
```

如无额外变更可跳过。

---

## Self-Review 记录

**1. Spec coverage:**
- Config 模型 → Task 1 ✓
- 3 个 DTO → Task 2 ✓
- ConfigService(CRUD/getValue/内置防删除/类型校验)→ Task 3 ✓
- Controller+Module+注册+export → Task 4 ✓
- 前端类型/API → Task 5 ✓
- 参数设置页面 → Task 6 ✓
- 菜单数据 → Task 7 ✓
- 冒烟验证 → Task 8 ✓
- 边界项(不做公开读取接口/分组/审计/环境区分)→ 设计即按此 ✓

**2. Placeholder scan:** 无 TBD/TODO;每步骤含具体代码/命令。Task 7 的 `<configMenuId>` 是运行时查询动态值,步骤已说明来源。

**3. Type consistency:**
- `configType` string/number/boolean/json 在 schema/DTO/Service 校验/前端枚举/`getValue` 解析一致 ✓
- `status` 0/1 在 schema/DTO/前端枚举一致 ✓
- `configKey`/`configValue`/`isBuiltin`/`name`/`remark` 在 DTO/service/前端 ConfigItem 一致 ✓
- API 函数名 `getConfigList/addConfig/editConfig/delConfig` 前后端一致 ✓
- ConfigService 方法名 `getConfigList/getConfigDetail/createConfig/updateConfig/deleteConfig/getValue` 在 controller 与测试调用处一致 ✓
- `UpdateConfigDto` 手动声明无默认值,避免 PartialType 默认值泄漏 ✓
