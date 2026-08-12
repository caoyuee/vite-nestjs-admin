# TypeORM → Prisma 迁移实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将后端 `backend_nestjs/` 的数据库层从 TypeORM 迁移到 Prisma 7，保持接口契约与业务行为完全一致（软删除、simple-array 列、JSON 列、分页、模糊查询）。

**Architecture:**
- Prisma 7 `prisma-client` generator（`moduleFormat = "cjs"`）输出到 `src/generated/prisma`，运行时通过 `@prisma/adapter-mariadb` 驱动适配器连接 MySQL，不再使用 Rust 引擎。
- 新增全局 `PrismaModule`/`PrismaService`，各 Service 注入 `PrismaService` 代替 `@InjectRepository`。
- 软删除由 Prisma 手动实现：所有查询加 `deleteTime: null` 过滤，删除改为 `updateMany({ data: { deleteTime: new Date() } })`。
- `simple-array`（roles/useMenus/useProTable/authButton）在 Prisma 中建模为 `String @db.Text`，通过 `src/utils/prisma-array.util.ts` 的 `parseCsvArray`/`toCsvArray` 双向转换，对外 API 仍返回数组。
- 数据库同步使用 `prisma db push`（非破坏式）。

**Tech Stack:** Prisma 7.9.1、@prisma/adapter-mariadb、NestJS 11、TypeScript 6、MySQL 3305/nestjs_vite

**前置约束（AGENTS.md）：**
- 只允许 `pnpm`。
- 新增依赖已获用户确认：`@prisma/client`、`@prisma/adapter-mariadb`、`dotenv`(dev)；迁移完成后移除 `typeorm`、`@nestjs/typeorm`、`mysql2`。
- 不擅自回滚他人改动（工作区现有 `prisma` devDep、`.env.development` DB 配置、`pnpm-workspace.yaml` 属本任务已有改动）。
- 每个任务完成后运行匹配的验证命令。

---

## 数据库现状（已核对，来源: information_schema 实查）

| 表 | 说明 |
| --- | --- |
| user | id, name, username, password, roles(TEXT null), phone, email, avatar, status(tinyint1), department_id(null), create_time/update_time datetime(6), delete_time timestamp(6) |
| role | id, sort, role, name, description, status, useMenus(TEXT), useProTable(TEXT), authButton(TEXT), create/update/delete_time |
| menu | id, index, type, parentId, path, name, nameZH, component, redirect(null), status, meta(JSON null), create/update/delete_time |
| department | id, parent_id, name(100), code(100 UNIQUE, index 名 `IDX_62690f4fe31da9eb824d909285`), sort, leader, phone, email, status, remark, create/update/delete_time |
| dictionary | id, sort, name, dictType, label, value, tag, create/update/delete_time |
| auth | id, sort, name, permission, type, description, create/update/delete_time |
| personnel | id, sort, username, gender, idCard, email, address, status(int), avatar, detail(JSON null), create/update/delete_time |

---

## Task 0: 依赖、环境变量、Prisma 配置与 schema

**Files:**
- Modify: `backend_nestjs/package.json`
- Modify: `backend_nestjs/.env.development`
- Modify: `backend_nestjs/.env.production`
- Modify: `backend_nestjs/.gitignore`
- Create: `backend_nestjs/prisma/schema.prisma`
- Create: `backend_nestjs/prisma.config.ts`

- [x] **Step 1: 安装依赖**

```bash
pnpm add @prisma/client @prisma/adapter-mariadb
pnpm add -D dotenv
```

Expected: 安装成功，无 peer 冲突报错。

- [x] **Step 2: 在两个 env 文件末尾追加 DATABASE_URL**

`.env.development` 追加（DB_PORT=3305, DB_NAME=nestjs_vite，与现有 DB_* 一致）：

```env
DATABASE_URL="mysql://root:asdzxc123.@localhost:3305/nestjs_vite"
```

`.env.production` 追加（镜像现有 DB_* = 3306/koajs-sql，不擅自改生产目标）：

```env
DATABASE_URL="mysql://root:asdzxc123.@localhost:3306/koajs-sql"
```

- [x] **Step 3: 创建 `prisma/schema.prisma`**

```prisma
generator client {
  provider     = "prisma-client"
  output       = "../src/generated/prisma"
  moduleFormat = "cjs"
}

datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

model User {
  id           Int       @id @default(autoincrement())
  name         String    @db.VarChar(255)
  username     String    @db.VarChar(255)
  password     String    @db.VarChar(255)
  roles        String?   @db.Text
  phone        String?   @db.VarChar(255)
  email        String?   @db.VarChar(255)
  avatar       String?   @db.VarChar(255)
  status       Boolean   @default(true)
  departmentId Int?      @map("department_id")
  createTime   DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime   DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime   DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("user")
}

model Role {
  id          Int       @id @default(autoincrement())
  sort        Int       @default(0)
  role        String    @db.VarChar(255)
  name        String    @db.VarChar(255)
  description String    @db.VarChar(255)
  status      Boolean   @default(true)
  useMenus    String    @db.Text
  useProTable String    @db.Text
  authButton  String    @db.Text
  createTime  DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime  DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime  DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("role")
}

model Menu {
  id         Int          @id @default(autoincrement())
  index      Int          @default(0)
  type       Int
  parentId   Int
  path       String       @db.VarChar(255)
  name       String       @db.VarChar(255)
  nameZH     String       @db.VarChar(255)
  component  String       @db.VarChar(255)
  redirect   String?      @db.VarChar(255)
  status     Boolean      @default(true)
  meta       Json?
  createTime DateTime?    @default(now()) @map("create_time") @db.DateTime(6)
  updateTime DateTime?    @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime DateTime?    @map("delete_time") @db.Timestamp(6)

  @@map("menu")
}

model Department {
  id         Int      @id @default(autoincrement())
  parentId   Int      @default(0) @map("parent_id")
  name       String   @db.VarChar(100)
  code       String   @unique(map: "IDX_62690f4fe31da9eb824d909285") @db.VarChar(100)
  sort       Int      @default(0)
  leader     String?  @db.VarChar(100)
  phone      String?  @db.VarChar(30)
  email      String?  @db.VarChar(100)
  status     Boolean  @default(true)
  remark     String?  @db.VarChar(500)
  createTime DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("department")
}

model Dictionary {
  id         Int       @id @default(autoincrement())
  sort       Int       @default(0)
  name       String    @db.VarChar(255)
  dictType   String    @db.VarChar(255)
  label      String    @db.VarChar(255)
  value      String    @db.VarChar(255)
  tag        String    @db.VarChar(255)
  createTime DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("dictionary")
}

model Auth {
  id          Int       @id @default(autoincrement())
  sort        Int       @default(0)
  name        String    @db.VarChar(255)
  permission  String    @db.VarChar(255)
  type        String    @db.VarChar(255)
  description String    @db.VarChar(255)
  createTime  DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime  DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime  DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("auth")
}

model Personnel {
  id         Int       @id @default(autoincrement())
  sort       Int       @default(0)
  username   String    @db.VarChar(255)
  gender     Int
  idCard     String    @db.VarChar(255)
  email      String    @db.VarChar(255)
  address    String    @db.VarChar(255)
  status     Int
  avatar     String    @db.VarChar(255)
  detail     Json?
  createTime DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("personnel")
}
```

- [x] **Step 4: 创建 `prisma.config.ts`（backend_nestjs 根目录）**

```ts
// 注意：必须用 CommonJS 导出（module.exports），不能用 `export default`。
// 原因：c12/jiti 会把 `export default` 的模块包装成 `{ default: {...} }`，
// 多出的 `default` 键触发 parsePrismaConfigShape 的 `onExcessProperty: "error"`，
// 报 "Failed to parse syntax of config file"。
const { defineConfig, env } = require('prisma/config');
const { config: loadEnv } = require('dotenv');

// 按运行环境加载与 NestJS ConfigModule 相同的 env 文件，供 CLI 读取 DATABASE_URL。
// 注意：Prisma CLI 不会自动加载 .env.development，必须在此显式加载。
loadEnv({
  path:
    process.env.NODE_ENV === 'production'
      ? '.env.production'
      : '.env.development',
});

module.exports = defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
```

> 附注：`schema.prisma` 的 `datasource db` 块**不能含 `url` 字段**。Prisma 7.9 校验报 P1012 "The datasource property `url` is no longer supported in schema files"，连接串只放在 `prisma.config.ts` 的 `datasource.url`（Migrate 用）与客户端构造的 driver adapter（运行时用）。

- [x] **Step 5: .gitignore 追加生成目录**

`backend_nestjs/.gitignore` 追加：

```gitignore
# Prisma generated client
/src/generated
```

- [x] **Step 6: 生成客户端并同步数据库**

```bash
pnpm prisma generate
pnpm prisma db push
```

Expected:
- `generate` 在 `src/generated/prisma/` 生成 `client.ts`/`models.ts` 等文件（实际产物为纯 `.ts`：`client.ts`、`models.ts`、`commonInputTypes.ts`、`enums.ts`、`browser.ts` + `internal/`、`models/`）。`client.ts` 导出 `PrismaClient`，Task 1 的 import 路径 `'../../generated/prisma/client'` 无需后缀，已验证正确。
- `db push` 输出 `Your database is now in sync with your Prisma schema`（已实际通过，数据库无差异，非破坏）。

- [x] **Step 7: 更新 package.json scripts**

```json
"postinstall": "prisma generate",
"prebuild": "prisma generate",
"prestart": "prisma generate",
"prestart:dev": "prisma generate",
"prestart:debug": "prisma generate",
"prebuild:bundle": "prisma generate",
"prisma:generate": "prisma generate",
"prisma:push": "prisma db push",
"prisma:studio": "prisma studio"
```

---

## Task 1: PrismaService 与全局模块

**Files:**
- Create: `backend_nestjs/src/common/services/prisma.service.ts`
- Create: `backend_nestjs/src/common/prisma.module.ts`
- Modify: `backend_nestjs/src/app.module.ts`
- Modify: `backend_nestjs/tsconfig.build.json`

- [x] **Step 1: 创建 `prisma.service.ts`**

```ts
/**
 * @file prisma.service.ts
 * @description Prisma 数据库服务 - 封装 PrismaClient 与 MySQL 驱动适配器
 *
 * 运行机制：
 * - 使用 @prisma/adapter-mariadb 驱动适配器连接 MySQL（Prisma 7 不再依赖 Rust 引擎）
 * - 连接参数从环境变量读取，与 ConfigModule 加载的 DB_* 保持一致
 * - onModuleInit 连接、onModuleDestroy 断开
 */

import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../../generated/prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      adapter: new PrismaMariaDb({
        host: process.env.DB_HOST || '127.0.0.1',
        port: parseInt(process.env.DB_PORT || '3306', 10),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || 'asdzxc123.',
        database: process.env.DB_NAME || 'nestjs_vite',
        connectionLimit: 10,
      }),
    });
  }

  /** 应用启动时建立数据库连接 */
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /** 应用关闭时断开数据库连接 */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
```

> 注：`@prisma/adapter-mariadb` 的 `PrismaMariaDb` 构造参数见官方 README（host/port/user/password/database/connectionLimit 对象形式）。

- [x] **Step 2: 创建 `prisma.module.ts`**

```ts
/**
 * @file prisma.module.ts
 * @description 全局 Prisma 模块 - 提供 PrismaService 供任意模块注入
 */
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './services/prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

- [x] **Step 3: 修改 `app.module.ts`**

- 移除 `import { TypeOrmModule } from '@nestjs/typeorm';`
- 移除 `import { getDatabaseConfig } from './config/database.config';`
- 新增 `import { PrismaModule } from './common/prisma.module';`
- 在 imports 中把 `TypeOrmModule.forRootAsync({...})` 整块替换为 `PrismaModule,`（放在 ConfigModule 之后）。

- [x] **Step 4: 修改 `tsconfig.build.json`**

`exclude` 追加 `"prisma.config.ts"`（该文件位于 src 外且仅 CLI 使用，避免 rootDir 报错）：

```json
"exclude": ["node_modules", "test", "dist", "**/*spec.ts", "prisma.config.ts"]
```

- [x] **Step 5: 验证生成产物与 import 路径**

查看 `src/generated/prisma/` 实际文件名。若生成 `.ts` 文件，import 路径为 `'../../generated/prisma/client'`（无后缀，nodenext+CJS 下可解析）；若生成 `.js`/`.d.ts`，也使用无后缀路径。Task 1 Step 1 中的 import 已按此编写；如运行时报模块解析错误，改为带 `.js` 后缀的 ESM 风格并同步所有引用。

验证：`pnpm type-check`（此时业务模块仍引用 TypeORM，会报错属预期，只确认 prisma 相关文件自身无类型错误）。

> 实测：type-check 通过（TypeORM 依赖仍在，业务模块无类型错误）。`pnpm build` 全链通过（prebuild generate + check + nest build），`dist/generated/prisma/*.js` 正常生成。额外做了运行时冒烟：实例化 `PrismaService` 连接真实 MySQL，`user.count({ where: { deleteTime: null } })` 返回 3，`department.count()` 返回 0，连接/查询/断开均正常。

---

## Task 2: 公共工具函数

**Files:**
- Create: `backend_nestjs/src/utils/prisma-array.util.ts`
- Modify: `backend_nestjs/src/utils/menu-tree.util.ts`

- [x] **Step 1: 创建 `prisma-array.util.ts`**

```ts
/**
 * @file prisma-array.util.ts
 * @description Prisma 字符串数组列（simple-array）转换工具
 *
 * 背景：原 TypeORM @Column('simple-array') 将数组以逗号分隔存为 TEXT，
 * Prisma 中建模为 String，需要在此双向转换，对外接口仍返回数组。
 */

/**
 * 解析数据库中的逗号分隔字符串为数组，过滤空项
 * @param value 数据库存储值，如 '1,2,3'
 * @returns 字符串数组
 */
export function parseCsvArray(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

/**
 * 将数组序列化为逗号分隔字符串
 * @param items 任意可转字符串的数组
 * @returns 数据库存储值，如 '1,2,3'
 */
export function toCsvArray(items: Array<string | number>): string {
  return items.map((item) => String(item)).join(',');
}
```

- [x] **Step 2: 修改 `menu-tree.util.ts`**

- 移除 `import { Menu } from '../entities/menu.entity';`，改为 `import { Menu } from '../generated/prisma/client';`
- `convertToSortedTree(menuData: Menu[])` 中构造节点时对 `meta` 做类型收窄（Prisma JSON 字段为 `JsonValue | null`）：

```ts
menuMap.set(item.id, {
  ...item,
  id: item.id,
  meta: (item.meta ?? undefined) as MenuTreeItem['meta'] | undefined,
  children: [],
});
```

`MenuTreeItem.meta` 保持原结构。`extractAndMergeAuthDataAdvanced` 与 `RoleItem` 不改（入参本就是数组，由调用方在 service 层转换）。

> 实测调整：Prisma `Menu` 的 `meta: JsonValue | null`、`createTime/updateTime: Date | null` 均比原实体更宽，因此 `MenuTreeItem.meta`、`createTime` 改为可空（`meta?`、`createTime?: Date | string | null`），与计划中的 `as MenuTreeItem['meta'] | undefined` 收窄写法匹配。树输出仅用于 JSON 序列化，无代码直接读取 `node.meta`，类型放宽无行为影响。

验证：`pnpm type-check` 中与 menu-tree 相关错误消失。

---

## Task 3: User 模块

**Files:**
- Modify: `backend_nestjs/src/modules/user/user.service.ts`
- Modify: `backend_nestjs/src/modules/user/user.module.ts`
- Modify: `backend_nestjs/src/modules/user/user.service.spec.ts`

- [x] **Step 1: 重写 `user.service.ts`**

构造函数改为 `constructor(private readonly prisma: PrismaService) {}`，删除 entities/typeorm import，所有仓库调用按以下映射改写：

| 原 TypeORM | 新 Prisma（this.prisma.user / this.prisma.department） |
| --- | --- |
| `userRepository.findOne({ where: { id } })` | `findFirst({ where: { id, deleteTime: null } })` |
| `userRepository.findOne({ where: { username } })` | `findFirst({ where: { username, deleteTime: null } })` |
| `userRepository.save({ ... })` | `create({ data: { ... } })`（不含 deleteTime，自动生成 createTime/updateTime） |
| `userRepository.update({ id }, data)` | `updateMany({ where: { id, deleteTime: null }, data })`，检查 `result.count === 0` |
| `userRepository.softDelete({ id })` | `updateMany({ where: { id, deleteTime: null }, data: { deleteTime: new Date() } })`，检查 `result.count === 0` |
| `userRepository.findAndCount({ where, skip, take, order })` | `findMany({ where, skip, take, orderBy: { createTime: 'desc' } })` + `count({ where })` |
| `departmentRepository.find({ where: { id: In(ids) } })` | `findMany({ where: { id: { in: ids } } })`（ids 非空时才查询，已守卫） |

关键点：
- `where` 对象除 `In` 外全部加 `deleteTime: null`；`In(ids)` → `id: { in: ids }`。
- `status` 为 Boolean，直接透传。
- 写入时 `roles` 用 `toCsvArray`：`roles: createUserDto.roles && createUserDto.roles.length > 0 ? toCsvArray(createUserDto.roles) : ''`（列可空，存 `''` 亦可，读取时 `parseCsvArray('')` 得 `[]`）。
- `appendDepartmentNames` 中 `users` 来自 Prisma 结果，`user.roles` 为字符串，但该函数不需要 roles，仅剥离 password：`const { password: _password, ...userWithoutPassword } = user;` 保持。
- 更新数据中 `updateData.roles = toCsvArray(updateUserDto.roles)`。
- 删除用户先 `findFirst` 校验存在（带 `deleteTime: null`），再 `updateMany` 软删除。

保留原方法签名、返回结构、异常类型与中文注释。

- [x] **Step 2: 重写 `user.module.ts`**

删除 TypeOrmModule import 与 `forFeature`，`imports` 清空（PrismaModule 为全局模块），保留 controllers/providers/exports：

```ts
@Module({
  imports: [],
  controllers: [UserController, SystemUsersController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
```

- [x] **Step 3: 重写 `user.service.spec.ts`**

Mock PrismaService 形状 `{ user: {...}, department: {...} }`，`createRepository` 改为对应 delegate：

```ts
type DelegateMock = Record<string, jest.Mock>;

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
});
```

- 用例 1（部门不存在拒绝创建）：`prisma.user.findFirst` 两次分别返回 null（用户名查重）——注意：`createUser` 先查用户名再查部门，需 `mockResolvedValueOnce(null).mockResolvedValueOnce(null)`；断言 `create` 未被调用。
- 用例 2（保存 departmentId）：`findFirst` 依次 null、`{ id: 1 }`；`create.mockResolvedValue({ id: 1 })`；断言 `create` 被以 `expect.objectContaining({ name, username, departmentId })` 调用。
- 用例 3（列表带 departmentName）：`findMany.mockResolvedValue([{ id:1, username:'lisi', password:'hashed', name:'李四', departmentId:1 }])`、`count.mockResolvedValue(1)`、`department.findMany.mockResolvedValue([{ id:1, name:'研发部' }])`；断言 `data.list` 含 departmentName 且无 password。

- [ ] **Step 4: 运行测试**（已推迟，见环境阻塞说明）

```bash
pnpm test -- user.service.spec.ts
```

Expected: 3 个用例全过。

> **环境阻塞说明（预先存在，与迁移无关）：** 本机缺失 `vcruntime140_1.dll`（VC++ 运行库），jest 30 依赖的 `unrs-resolver`（Rust 原生绑定）无法加载，`pnpm test` 全部无法运行（报 `Module ts-jest in the transform option was not found`）。已由用户决定**先跳过测试验证**，迁移完成后统一处理（选项：安装 VC++ Redistributable，或配置自定义 jest resolver 绕过 unrs-resolver）。

---

## Task 4: Role 模块

**Files:**
- Modify: `backend_nestjs/src/modules/role/role.service.ts`
- Modify: `backend_nestjs/src/modules/role/role.module.ts`

- [x] **Step 1: 重写 `role.service.ts`**

构造函数 `constructor(private readonly prisma: PrismaService) {}`。映射：

| 原 TypeORM | 新 Prisma |
| --- | --- |
| `roleRepository.save(new Role())` | `role.create({ data: { sort, role, name, description, status, useProTable: toCsvArray(...), authButton: toCsvArray(...), useMenus: toCsvArray(...) } })` |
| `roleRepository.findAndCount(...)` | `role.findMany(...)` + `role.count(...)`，`orderBy: [{ sort: 'asc' }, { createTime: 'desc' }]` |
| `roleRepository.findOne({ where: { id } })` | `role.findFirst({ where: { id, deleteTime: null } })` |
| `roleRepository.update({ id }, data)` | `role.updateMany({ where: { id, deleteTime: null }, data })`，检查 `count === 0` |
| `roleRepository.findBy({ id: In(ids) })` | `role.findMany({ where: { id: { in: ids }, deleteTime: null } })` |
| `roleRepository.softDelete({ id })` | `role.updateMany({ where: { id, deleteTime: null }, data: { deleteTime: new Date() } })` |
| `userRepository.findOne({ where: { id } })` | `user.findFirst({ where: { id, deleteTime: null } })` |
| `authRepository.findBy({ id: In(ids) })` | `auth.findMany({ where: { id: { in: ids }, deleteTime: null } })` |

关键点：
- `getRoleInfo`：`const roleIds = parseCsvArray(user.roles);`（原 `user.roles || []`）。`roleIds.length === 0` 提前返回逻辑保留。
- 传给 `extractAndMergeAuthDataAdvanced` 前转换：`useMenus: parseCsvArray(r.useMenus)`、`useProTable: parseCsvArray(r.useProTable)`、`authButton: parseCsvArray(r.authButton)`、`id: String(r.id)`。
- `authButtonIds`/`useProTableIds` 查询前判空：为空则结果数组为 `[]`，跳过 `auth.findMany`（避免 Prisma `in: []` 抛错）。
- `updateData.useMenus = toCsvArray(updateRoleDto.useMenus.map(String))`；`authButton`/`useProTable` 直接 `toCsvArray(dto) || ''`。注意 DTO 的 `useProTable`/`authButton` 是 `string[]`，用 `toCsvArray`。
- `createRole` 的 `useProTable = createRoleDto.useProTable || []` → `toCsvArray(...)`；`authButton` 同理。

- [x] **Step 2: 重写 `role.module.ts`**

删除 TypeORM import 与 `forFeature`，`imports: []`，保留 controllers/providers/exports。

- [x] **Step 3: 验证**

`pnpm type-check` 该文件无类型错误。（已通过：tsc 0 错误，ESLint 0 错误 0 警告；jest 因环境阻塞暂停）

---

## Task 5: Menu 模块

**Files:**
- Modify: `backend_nestjs/src/modules/menu/menu.service.ts`
- Modify: `backend_nestjs/src/modules/menu/menu.controller.ts`
- Modify: `backend_nestjs/src/modules/menu/menu.module.ts`

- [x] **Step 1: 重写 `menu.service.ts`**

构造函数 `constructor(private readonly prisma: PrismaService) {}`。映射：

| 原 TypeORM | 新 Prisma |
| --- | --- |
| `menuRepository.save({ ... })`（create） | `menu.create({ data: { index, parentId, path, name, nameZH, type, component, redirect: ?? null, meta: createMenuDto.meta as Prisma.InputJsonValue, status } })` |
| `menuRepository.findOne({ where: { id } })` | `menu.findFirst({ where: { id, deleteTime: null } })` |
| `menuRepository.save(menu)`（update） | `menu.update({ where: { id }, data: { ...updateData } })` |
| `menuRepository.softDelete({ id })` | `menu.updateMany({ where: { id, deleteTime: null }, data: { deleteTime: new Date() } })` |
| `menuRepository.findBy({ id: In(ids) })` | `menu.findMany({ where: { id: { in: ids }, deleteTime: null } })`（ids 空时提前返回空） |
| `menuRepository.find()` | `menu.findMany({ where: { deleteTime: null } })` |

关键点：
- `createMenu`：`meta: (createMenuDto.meta ?? undefined) as Prisma.InputJsonValue`；`nameZH: createMenuDto.meta?.title ?? ''` 保持。
- `updateMenu`：更新逻辑改为组装 `data` 对象（不再用 `menu.index = ...` 实体赋值后 save）。`meta` 合并：读取现有 `menu.meta`（`JsonValue | null`），`const mergedMeta = { ...(menu.meta as Record<string, unknown> | null), ...updateMenuDto.meta };`，若更新了 title 同步 `data.nameZH`。把 `meta` 作为 `Prisma.InputJsonValue` 写入。
- `getMenuList`：入参 `menuIds` 可能为空 → 空时直接返回 `{ code:200, message:'success', data:[] }`（避免 `in: []`）。
- 新增方法 `getCurrentUserMenus(roleIds: Array<string | number>)`（承接 controller 里原 role→menus 逻辑）：

```ts
async getCurrentUserMenus(roleIds: Array<string | number>) {
  const ids = roleIds.map((id) => Number(id)).filter((n) => !Number.isNaN(n));
  if (ids.length === 0) {
    return { code: 200, message: '未获取到菜单', data: [] };
  }
  const roleList = await this.prisma.role.findMany({
    where: { id: { in: ids }, deleteTime: null },
  });
  if (!roleList || roleList.length === 0) {
    return { code: 200, message: '未获取到菜单', data: [] };
  }
  const menuIds = roleList.flatMap((role) => parseCsvArray(role.useMenus));
  return this.getMenuList([...new Set(menuIds)]);
}
```

- [x] **Step 2: 重写 `menu.controller.ts`**

- 移除 `Role`/`InjectRepository`/`Repository`/`In` 的 import。
- 构造函数只保留 `private readonly menuService: MenuService`。
- `getMenuList`（旧控制器）与 `getCurrentMenus`（语义化控制器）改为调用 `this.menuService.getCurrentUserMenus(user.roles)`。
- 其余路由不变。

- [x] **Step 3: 重写 `menu.module.ts`**

`imports: []`，移除 TypeORM import，controllers 仍为 `[MenuController, SystemMenuController]`。

- [x] **Step 4: 验证**

`pnpm type-check` 无错误。（已通过：tsc 0 错误，ESLint 0 错误 0 警告）

---

## Task 6: Department 模块

**Files:**
- Modify: `backend_nestjs/src/modules/department/department.service.ts`
- Modify: `backend_nestjs/src/modules/department/department.module.ts`
- Modify: `backend_nestjs/src/modules/department/department.service.spec.ts`

- [x] **Step 1: 重写 `department.service.ts`**

构造函数 `constructor(private readonly prisma: PrismaService) {}`。映射：

| 原 TypeORM | 新 Prisma |
| --- | --- |
| `departmentRepository.findAndCount({ where, order })` | `department.findMany({ where, orderBy: [{ sort: 'asc' }, { createTime: 'desc' }] })` + `count({ where })` |
| `departmentRepository.findOne({ where: { id } })` | `findFirst({ where: { id, deleteTime: null } })` |
| `departmentRepository.findOne({ where: { code } })` | `findFirst({ where: { code, deleteTime: null } })` |
| `departmentRepository.findOne({ where: { parentId: id } })` | `findFirst({ where: { parentId: id, deleteTime: null } })` |
| `departmentRepository.create({...})` + `save()` | `create({ data: { ... } })` |
| `departmentRepository.update({ id }, data)` | `updateMany({ where: { id, deleteTime: null }, data })`，检查 `count === 0` |
| `departmentRepository.softDelete({ id })` | `updateMany({ where: { id, deleteTime: null }, data: { deleteTime: new Date() } })` |

关键点：
- 模糊查询：`where.name = Like(\`%${name}%\`)` → `where.name = { contains: filters.name }`；`code` 同理。
- `buildDepartmentTree` 入参为 `Department[]`（Prisma 模型），其字段类型一致（parentId 等），逻辑不改。
- 校验子部门存在用 `findFirst({ where: { parentId: id, deleteTime: null } })`。
- `assertCodeAvailable`：`findFirst({ where: { code, deleteTime: null } })`，`existing && existing.id !== excludeId` 判断保持。

- [x] **Step 2: 重写 `department.module.ts`**

`imports: []`。

- [x] **Step 3: 重写 `department.service.spec.ts`**

Mock `{ department: { findMany, count, findFirst, create, updateMany } }`。用例保持：
- 树结构用例：`findMany.mockResolvedValue([...])`、`count.mockResolvedValue(3)`，断言同现有。
- 删除子部门用例：`findFirst.mockResolvedValueOnce({ id:1 }).mockResolvedValueOnce({ id:2 })`，断言抛出 BadRequestException 且 `updateMany` 未调用。

- [x] **Step 4: 运行测试**（已通过：tsc 0 错误，ESLint 0 错误 0 警告；jest 因环境阻塞暂停，见 Task 3 Step 4 说明）

---

## Task 7: Dictionary 模块

**Files:**
- Modify: `backend_nestjs/src/modules/dictionary/dictionary.service.ts`
- Modify: `backend_nestjs/src/modules/dictionary/dictionary.module.ts`

- [x] **Step 1: 重写 `dictionary.service.ts`**

构造函数 `constructor(private readonly prisma: PrismaService) {}`。映射同 department（findAndCount → findMany+count、findOne → findFirst、save → create、update → updateMany、softDelete → updateMany+deleteTime）。`Like` → `{ contains }`。`orderBy: [{ sort: 'asc' }, { createTime: 'desc' }]`。

- [x] **Step 2: 重写 `dictionary.module.ts`**

`imports: []`。

- [x] **Step 3: 验证**（已通过：tsc 0 错误，ESLint 0 错误 0 警告）

---

## Task 8: Auth 模块

**Files:**
- Modify: `backend_nestjs/src/modules/auth/auth.service.ts`
- Modify: `backend_nestjs/src/modules/auth/auth.module.ts`
- Modify: `backend_nestjs/src/modules/auth/auth.service.spec.ts`

- [x] **Step 1: 重写 `auth.service.ts`**

构造函数改为 `constructor(private readonly prisma: PrismaService, private readonly jwtService: JwtService, @Inject(REDIS_CLIENT) private readonly redis: Redis, private readonly captchaService: CaptchaService) {}`。

`login` 中：

```ts
const user = await this.prisma.user.findFirst({
  where: { username: loginDto.username, deleteTime: null },
});
```

`payload.roles = parseCsvArray(user.roles);`（原 `user.roles || []`）。其余（captcha 校验、bcrypt、jwt.sign、redis.set、logout、validateToken）不变。

- [x] **Step 2: 重写 `auth.module.ts`**

移除 `TypeOrmModule.forFeature([User])` 与相关 import，其余（Passport/JWT/Redis provider）保留。

- [x] **Step 3: 重写 `auth.service.spec.ts`**

`userRepository` mock 改为 `{ findFirst: jest.fn() }`，其余 mock（jwtService/redis/captchaService）不变。`createService` 中 `new AuthService(prismaMock as unknown as PrismaService, ...)`。用例断言不变（captcha 校验优先、登录成功、captcha 一次性）。已通过：tsc 0 错误，ESLint 0 错误 0 警告。

- [ ] **Step 4: 运行测试**（jest 因环境阻塞暂停，见 Task 3 Step 4 说明）

---

## Task 9: Auth-Permission 模块

**Files:**
- Modify: `backend_nestjs/src/modules/auth-permission/auth-permission.service.ts`
- Modify: `backend_nestjs/src/modules/auth-permission/auth-permission.module.ts`

- [x] **Step 1: 重写 `auth-permission.service.ts`**

构造函数 `constructor(private readonly prisma: PrismaService) {}`。`getAuthBtns`：`Like` → `{ contains }`，`findAndCount` → `auth.findMany({ where, skip, take, orderBy: [{ sort: 'asc' }, { createTime: 'desc' }] })` + `auth.count({ where })`。`where` 加 `deleteTime: null`。返回结构不变。

- [x] **Step 2: 重写 `auth-permission.module.ts`**

`imports: []`。

- [x] **Step 3: 验证**（已通过：tsc 0 错误，ESLint 0 错误 0 警告）

---

## Task 10: 移除 TypeORM 残留

**Files:**
- Delete: `backend_nestjs/src/entities/`（7 个实体文件）
- Delete: `backend_nestjs/src/config/database.config.ts`
- Modify: `backend_nestjs/package.json`
- Modify: `backend_nestjs/webpack.config.js`

- [x] **Step 1: 删除 entities 目录与 database.config.ts**

删除后全局搜索确认无残留引用（`grep -r "entities/" src`；`grep -r "getDatabaseConfig" src`）。

- [x] **Step 2: 移除 package.json 中 `typeorm`、`@nestjs/typeorm`、`mysql2`**

```bash
pnpm remove typeorm @nestjs/typeorm mysql2
```

- [x] **Step 3: 更新 webpack.config.js**

从 `ignoredOptionalModules` 移除 `mysql`、`typeorm-aurora-data-api-driver`，并把注释改为仅说明 NestJS 可选平台驱动（TypeORM 已移除）。`mariadb` 驱动随 bundle 打包，不 ignore。

- [x] **Step 4: 全局验证**（已通过：tsc 0 错误，ESLint exit 0（仅生成代码/历史 spec 的既有 warning），`nest build` exit 0；jest 因环境阻塞暂停，见 Task 3 Step 4 说明）

---

## Task 11: 文档更新

**Files:**
- Modify: `AGENTS.md`
- Modify: `readme.md`

- [x] **Step 1: 更新 AGENTS.md 后端规则**

把“实体放在 `src/entities/`”等 TypeORM 描述改为 Prisma：
- 新增 `prisma/schema.prisma` 为数据库 schema 唯一来源。
- 生成客户端在 `src/generated/prisma/`（gitignore，构建/安装时由 `prisma generate` 生成）。
- 数据库访问统一通过 `PrismaService`（全局模块）注入，不使用 Repository。
- 软删除：查询须带 `deleteTime: null` 过滤，删除用 `updateMany` 置 `deleteTime`。
- 新增脚本命令 `pnpm prisma:push` / `pnpm prisma:generate` 说明。

- [x] **Step 2: 更新 readme.md**

更新后端技术栈表格与启动说明（TypeORM → Prisma 7 + driver adapter）。

---

## Task 12: 端到端验证

- [x] **Step 1: 启动应用冒烟**

```bash
pnpm start:dev
```

Expected: Nest 启动日志无报错，`PrismaService` 连接成功。已通过（`node dist/main` 启动成功，全部路由映射，Redis 连接成功）。

- [x] **Step 2: 手工接口抽查（需数据库/Redis）**

至少验证：
- `POST /api/system/auth/login` 登录成功返回 token。✓（验证码从 SVG 提取；roles 正确解析为 `["1","2"]`）
- `GET /api/system/users/me`（或现有获取用户信息接口）返回用户数据。✓
- `GET /api/system/menus/current` 返回菜单树。✓（13 条，顶层 home）
- `GET /api/system/departments`（或现有接口）返回部门树。✓（空库返回空树，路由正常）
- 用户列表接口返回 `departmentName` 且不含 `password`。✓

若无法自动化，说明人工验证步骤与结果。

- [x] **Step 3: bundle 构建验证**

```bash
pnpm build:bundle
```

Expected: `dist-bundle/main.js` 生成成功（Prisma 生成客户端与 mariadb 驱动正常打入 bundle）。已通过，但需修复 webpack 解析：Prisma 生成客户端用 `.js` 后缀引用同名 `.ts` 文件，webpack 需在 `resolve.extensionAlias` 配 `'.js': ['.ts', '.js']`。bundle 启动冒烟通过。

---

## 已知风险与应对

1. **Prisma `in: []` 抛错**：所有 `id: { in: ids }` 前判空（各 service 已列守卫）。
2. **JSON 字段类型**：`meta`/`detail` 为 `JsonValue | null`，写入用 `Prisma.InputJsonValue` 断言，读取在 menu-tree 中收窄。
3. **`@updatedAt` 与 DB `ON UPDATE CURRENT_TIMESTAMP`**：行为一致（应用侧更新），db push 若调整列属性为非破坏变更。
4. **`prisma-client` 生成文件后缀**：Task 1 Step 5 按实际产物调整 import 路径。
5. **webpack bundle mariadb**：Task 12 Step 3 验证；若失败，将 mariadb 加入 externals 并在运行时 node_modules 提供。
6. **生产 env 不动**：`.env.production` 仅镜像追加 DATABASE_URL，不改 DB_*。

## Self-Review 记录

- 覆盖检查：7 张表 schema（Task 0）、全局 PrismaService（Task 1）、工具函数（Task 2）、user/role/menu/department/dictionary/auth/auth-permission 七模块（Task 3-9）、TypeORM 清理（Task 10）、文档（Task 11）、验证（Task 12）✓
- 类型一致性：`PrismaService` 单例全局注入；`parseCsvArray`/`toCsvArray` 命名在全文一致；`getCurrentUserMenus` 在 service 定义、controller 两处调用一致 ✓
- 无占位符：所有新文件含完整代码；service 改写规则以映射表+关键代码明确到每个方法 ✓
