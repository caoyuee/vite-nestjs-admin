# 数据权限(dataScope)实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为角色增加数据范围配置(dataScope),并在用户/登录日志/操作日志/公告/文件五个列表查询中按数据范围过滤,对齐若依框架的数据权限能力。

**Architecture:** Role 表新增 `dataScope`(1-5 档)与 `customDept`(自定义部门 CSV)字段;新建全局 `DataScopeService` 负责解析当前用户的数据范围(超管豁免、多角色并集、子孙部门展开)并生成各模型的 Prisma where 片段;四个业务 Service 显式合并 where 片段;前端角色抽屉增加数据范围下拉与部门树多选。

**Tech Stack:** NestJS 11 + Prisma 7(class-validator DTO)、Jest 单测、Vue 3 + Element Plus(el-select/el-tree-select)、ProTable。

**设计文档:** `docs/superpowers/specs/2026-12-05-data-scope-design.md`(唯一需求来源,本计划不重复设计论证)

**执行环境约定:**

- 统一 `pnpm`,禁止 npm/yarn
- 后端命令都在 `backend_nestjs/` 下执行,前端命令都在 `fronted_vite/` 下执行
- `pnpm prisma:push` 需要本地 PostgreSQL(docker-compose);执行前先 `docker compose ps` 确认,未启动则 `docker compose up -d` 后重试
- 测试单跑模式:`pnpm test <文件名关键字>`(jest pattern)
- 每个任务结束都提交,提交格式 `<type>(<scope>): <subject>`

**文件结构总览:**

| 文件 | 动作 | 职责 |
| --- | --- | --- |
| `backend_nestjs/prisma/schema.prisma` | 修改 | Role 加 dataScope/customDept 字段 |
| `backend_nestjs/src/common/constants/data-scope.constants.ts` | 新建 | 数据范围枚举与类型 |
| `backend_nestjs/src/common/services/data-scope.service.ts` | 新建 | 范围解析 + where 片段 builder |
| `backend_nestjs/src/common/services/data-scope.service.spec.ts` | 新建 | 解析/builder 单测 |
| `backend_nestjs/src/common/data-scope.module.ts` | 新建 | 全局模块注册导出 |
| `backend_nestjs/src/app.module.ts` | 修改 | imports 加 DataScopeModule |
| `backend_nestjs/src/modules/role/dto/create-role.dto.ts` `update-role.dto.ts` | 修改 | DTO 加字段 |
| `backend_nestjs/src/modules/role/role.service.ts`(+spec) | 修改/新建 | 字段组装校验 + 列表返回数组 |
| `backend_nestjs/src/modules/user/user.controller.ts` `user.service.ts`(+spec) | 修改 | 列表接入数据范围 |
| `backend_nestjs/src/modules/log/log.controller.ts` `log.service.ts` | 修改 | 两类日志接入 |
| `backend_nestjs/src/modules/notice/notice.controller.ts` `notice.service.ts`(+spec) | 修改 | 公告列表接入 |
| `backend_nestjs/src/modules/upload/file.controller.ts` `upload-file.service.ts`(+spec) | 修改 | 文件列表接入 |
| `fronted_vite/src/api/interface/index.ts` | 修改 | Role 接口加字段 |
| `fronted_vite/src/views/system/roleManage/components/RoleDrawer.vue` | 修改 | 数据范围表单 |
| `fronted_vite/src/views/system/roleManage/index.vue` | 修改 | 列表加数据权限列 |

---

### Task 1: 数据模型与常量

**Files:**
- Modify: `backend_nestjs/prisma/schema.prisma`(Role 模型,约 30-45 行)
- Create: `backend_nestjs/src/common/constants/data-scope.constants.ts`

- [ ] **Step 1: 修改 schema.prisma 的 Role 模型**

在 Role 模型 `authButton String @db.Text` 之后、`createTime` 之前插入两个字段(保持既有字段不动):

```prisma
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
  dataScope   Int       @default(1) @map("data_scope")
  customDept  String    @default("") @map("custom_dept") @db.Text
  createTime  DateTime? @default(now()) @map("create_time") @db.Timestamp(6)
  updateTime  DateTime? @updatedAt @map("update_time") @db.Timestamp(6)
  deleteTime  DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("role")
}
```

- [ ] **Step 2: 推送 schema 并重新生成客户端**

```bash
cd backend_nestjs
docker compose ps   # 在仓库根目录确认 postgres/redis 状态
pnpm prisma:push
pnpm prisma:generate
```

Expected: 两次命令都以成功退出;`src/generated/prisma` 下重新生成。

- [ ] **Step 3: 新建常量文件 `src/common/constants/data-scope.constants.ts`**

```ts
/**
 * @file data-scope.constants.ts
 * @description 数据权限(数据范围)常量与类型定义
 *
 * 与若依(RuoYi)对齐的 5 档数据范围:
 * 1=全部数据 2=自定义部门 3=本部门 4=本部门及以下 5=仅本人
 */

/** 数据范围取值 */
export const DATA_SCOPE = {
  /** 全部数据 */
  ALL: 1,
  /** 自定义部门(按角色 customDept 配置) */
  CUSTOM: 2,
  /** 本部门 */
  DEPT: 3,
  /** 本部门及以下(含全部子孙部门) */
  DEPT_AND_CHILD: 4,
  /** 仅本人 */
  SELF: 5,
} as const;

export type DataScopeValue = (typeof DATA_SCOPE)[keyof typeof DATA_SCOPE];

/**
 * 数据范围解析结果
 *
 * - all:不做过滤
 * - filter:可见数据 = deptIds 部门内的数据;selfOnly 为 true 时再并入本人(userId)的数据
 */
export type DataScopeResult =
  | { kind: 'all' }
  | { kind: 'filter'; deptIds: number[]; selfOnly: boolean; userId: number };

/** 数据范围展示名(前端下拉/列表 tag 使用) */
export const DATA_SCOPE_LABELS: Record<number, string> = {
  [DATA_SCOPE.ALL]: '全部数据',
  [DATA_SCOPE.CUSTOM]: '自定义部门',
  [DATA_SCOPE.DEPT]: '本部门',
  [DATA_SCOPE.DEPT_AND_CHILD]: '本部门及以下',
  [DATA_SCOPE.SELF]: '仅本人',
};
```

- [ ] **Step 4: 验证类型检查通过**

```bash
cd backend_nestjs && pnpm check
```

Expected: 退出码 0。

- [ ] **Step 5: 提交**

```bash
git add backend_nestjs/prisma/schema.prisma backend_nestjs/src/common/constants/data-scope.constants.ts
git commit -m "feat(nestjs): 角色数据范围字段与数据权限常量"
```

---

### Task 2: DataScopeService 单元测试(先写失败测试)

**Files:**
- Create: `backend_nestjs/src/common/services/data-scope.service.spec.ts`

- [ ] **Step 1: 写测试文件**

mock 风格与 `src/modules/post/post.service.spec.ts` 一致(直接 new Service + 手工 prisma mock):

```ts
import { NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { DataScopeService } from './data-scope.service';

const createPrisma = () => ({
  role: { findMany: jest.fn() },
  user: { findFirst: jest.fn(), findMany: jest.fn() },
  department: { findMany: jest.fn() },
});

/** 构造角色记录 */
const role = (id: number, dataScope: number, customDept = '', roleKey = `role_${id}`) => ({
  id,
  role: roleKey,
  status: true,
  dataScope,
  customDept,
});

describe('DataScopeService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: DataScopeService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new DataScopeService(prisma as unknown as PrismaService);
  });

  describe('resolveScope', () => {
    it('用户 ID=1 时豁免,返回 all,不查角色', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 1, roles: '3', departmentId: 9 });
      await expect(service.resolveScope('1')).resolves.toEqual({ kind: 'all' });
      expect(prisma.role.findMany).not.toHaveBeenCalled();
    });

    it('拥有 admin 角色时豁免,返回 all', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 2, roles: '3', departmentId: 1 });
      prisma.role.findMany.mockResolvedValue([role(3, 5, '', 'admin')]);
      await expect(service.resolveScope('2')).resolves.toEqual({ kind: 'all' });
    });

    it('用户不存在时抛出 NotFoundException', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(service.resolveScope('999')).rejects.toThrow(NotFoundException);
    });

    it('无角色时仅本人', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 5, roles: '', departmentId: null });
      await expect(service.resolveScope('5')).resolves.toEqual({
        kind: 'filter',
        deptIds: [],
        selfOnly: true,
        userId: 5,
      });
    });

    it('角色查询条件带 status: true 且过滤软删除', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 6, roles: '10', departmentId: 1 });
      prisma.role.findMany.mockResolvedValue([]);
      await service.resolveScope('6');
      expect(prisma.role.findMany).toHaveBeenCalledWith({
        where: { id: { in: [10] }, status: true, deleteTime: null },
      });
    });

    it('本部门及以下:展开全部子孙部门,不含兄弟部门', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 6, roles: '10', departmentId: 1 });
      prisma.role.findMany.mockResolvedValue([role(10, 4)]);
      prisma.department.findMany.mockResolvedValue([
        { id: 1, parentId: 0 },
        { id: 11, parentId: 1 },
        { id: 111, parentId: 11 },
        { id: 2, parentId: 0 },
      ]);
      const result = (await service.resolveScope('6')) as { deptIds: number[]; selfOnly: boolean };
      expect([...result.deptIds].sort((a, b) => a - b)).toEqual([1, 11, 111]);
      expect(result.selfOnly).toBe(false);
    });

    it('多角色取并集:自定义部门 ∪ 本部门 ∪ 本人', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 7, roles: '20,21,22', departmentId: 3 });
      prisma.role.findMany.mockResolvedValue([role(20, 2, '100,101'), role(21, 3), role(22, 5)]);
      prisma.department.findMany.mockResolvedValue([
        { id: 100, parentId: 0 },
        { id: 101, parentId: 0 },
        { id: 3, parentId: 0 },
      ]);
      const result = (await service.resolveScope('7')) as { deptIds: number[]; selfOnly: boolean };
      expect([...result.deptIds].sort((a, b) => a - b)).toEqual([3, 100, 101]);
      expect(result.selfOnly).toBe(true);
    });

    it('任一角色为全部数据时返回 all', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 8, roles: '30,31', departmentId: 1 });
      prisma.role.findMany.mockResolvedValue([role(30, 5), role(31, 1)]);
      await expect(service.resolveScope('8')).resolves.toEqual({ kind: 'all' });
    });

    it('自定义部门中的不存在/已删除部门被过滤', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 9, roles: '40', departmentId: null });
      prisma.role.findMany.mockResolvedValue([role(40, 2, '100,200')]);
      prisma.department.findMany.mockResolvedValue([{ id: 100, parentId: 0 }]);
      const result = (await service.resolveScope('9')) as { deptIds: number[]; selfOnly: boolean };
      expect(result.deptIds).toEqual([100]);
      expect(result.selfOnly).toBe(false);
    });
  });

  describe('buildUserWhere', () => {
    it('all 返回空对象', () => {
      expect(service.buildUserWhere({ kind: 'all' })).toEqual({});
    });

    it('filter:部门集合 ∪ 本人', () => {
      expect(
        service.buildUserWhere({ kind: 'filter', deptIds: [1, 2], selfOnly: true, userId: 7 }),
      ).toEqual({ OR: [{ departmentId: { in: [1, 2] } }, { id: 7 }] });
    });

    it('filter:仅部门不含本人', () => {
      expect(
        service.buildUserWhere({ kind: 'filter', deptIds: [3], selfOnly: false, userId: 7 }),
      ).toEqual({ OR: [{ departmentId: { in: [3] } }] });
    });

    it('filter:无部门且不含本人时查不到任何数据', () => {
      expect(
        service.buildUserWhere({ kind: 'filter', deptIds: [], selfOnly: false, userId: 7 }),
      ).toEqual({ id: -1 });
    });
  });

  describe('buildOwnerWhere', () => {
    it('all 返回空对象', async () => {
      await expect(service.buildOwnerWhere({ kind: 'all' }, 'userId')).resolves.toEqual({});
    });

    it('filter:解析范围内用户后按归属字段过滤', async () => {
      prisma.user.findMany.mockResolvedValue([{ id: 3 }, { id: 4 }]);
      const where = await service.buildOwnerWhere(
        { kind: 'filter', deptIds: [1], selfOnly: true, userId: 7 },
        'uploaderId',
      );
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { deleteTime: null, OR: [{ departmentId: { in: [1] } }, { id: 7 }] },
        select: { id: true },
      });
      expect(where).toEqual({ uploaderId: { in: [3, 4] } });
    });

    it('范围内无用户时返回查不到任何数据的条件', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      const where = await service.buildOwnerWhere(
        { kind: 'filter', deptIds: [], selfOnly: false, userId: 7 },
        'publisherId',
      );
      expect(where).toEqual({ publisherId: { in: [-1] } });
    });
  });

  describe('buildLoginLogWhere', () => {
    it('filter:解析范围内用户后按 username 过滤', async () => {
      prisma.user.findMany.mockResolvedValue([
        { id: 3, username: 'tom' },
        { id: 4, username: 'jerry' },
      ]);
      const where = await service.buildLoginLogWhere({
        kind: 'filter',
        deptIds: [1],
        selfOnly: false,
        userId: 7,
      });
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { deleteTime: null, OR: [{ departmentId: { in: [1] } }] },
        select: { username: true },
      });
      expect(where).toEqual({ username: { in: ['tom', 'jerry'] } });
    });

    it('范围内无用户时返回空匹配条件', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      const where = await service.buildLoginLogWhere({
        kind: 'filter',
        deptIds: [],
        selfOnly: false,
        userId: 7,
      });
      expect(where).toEqual({ username: { in: [''] } });
    });
  });
});
```

- [ ] **Step 2: 运行确认失败**

```bash
cd backend_nestjs && pnpm test data-scope
```

Expected: FAIL,报错 `Cannot find module './data-scope.service'`(或等价编译错误)。

- [ ] **Step 3: 提交失败测试**

```bash
git add backend_nestjs/src/common/services/data-scope.service.spec.ts
git commit -m "test(nestjs): 数据权限服务单元测试(先行)"
```

---

### Task 3: DataScopeService 实现与全局注册

**Files:**
- Create: `backend_nestjs/src/common/services/data-scope.service.ts`
- Create: `backend_nestjs/src/common/data-scope.module.ts`
- Modify: `backend_nestjs/src/app.module.ts`(imports 区)

- [ ] **Step 1: 实现 `data-scope.service.ts`**

```ts
/**
 * @file data-scope.service.ts
 * @description 数据权限(数据范围)服务
 *
 * 职责:
 * 1. resolveScope:解析当前用户的数据范围(超管豁免、多角色取并集、子孙部门展开)
 * 2. buildUserWhere / buildOwnerWhere / buildLoginLogWhere:生成各模型的 Prisma where 片段
 *
 * 语义(与若依对齐,设计文档 docs/superpowers/specs/2026-12-05-data-scope-design.md):
 * - 用户 ID=1 或拥有 role='admin' 角色时豁免,不做过滤
 * - 多角色取并集:任一角色为"全部"即全部;否则部门范围并集,任一角色为"仅本人"则并入本人数据
 * - 停用/已删除角色不参与合并
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from './prisma.service';
import { parseCsvArray } from '../../utils/prisma-array.util';
import { DATA_SCOPE, DataScopeResult } from '../constants/data-scope.constants';

/** 可挂数据范围的"归属用户 ID"字段(OperationLog.userId / Notice.publisherId / UploadFile.uploaderId) */
export type OwnerUserIdField = 'userId' | 'publisherId' | 'uploaderId';

/** 空范围的防御性条件:ID -1 / 空用户名匹配不到任何记录 */
const MATCH_NOTHING_ID = -1;
const MATCH_NOTHING_USERNAME = '';

@Injectable()
export class DataScopeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 解析用户的数据范围
   *
   * @param userId 当前登录用户 ID(JWT sub),内部查库取最新 roles/departmentId,不信任 token 旧值
   * @returns 范围结果
   * @throws {NotFoundException} 用户不存在
   */
  async resolveScope(userId: string): Promise<DataScopeResult> {
    const user = await this.prisma.user.findFirst({
      where: { id: Number(userId), deleteTime: null },
      select: { id: true, roles: true, departmentId: true },
    });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    // 超管豁免:ID=1 直接放行
    if (user.id === 1) {
      return { kind: 'all' };
    }

    // roles 列为角色 ID CSV,解析为数字并过滤非法项
    const roleIds = parseCsvArray(user.roles)
      .map(Number)
      .filter((id) => Number.isInteger(id));
    if (roleIds.length === 0) {
      return { kind: 'filter', deptIds: [], selfOnly: true, userId: user.id };
    }

    const roles = await this.prisma.role.findMany({
      where: { id: { in: roleIds }, status: true, deleteTime: null },
    });
    // 角色全部失效(停用/删除)时按无角色处理
    if (roles.length === 0) {
      return { kind: 'filter', deptIds: [], selfOnly: true, userId: user.id };
    }
    // admin 角色豁免(双保险,避免误配导致管理员看不到数据)
    if (roles.some((r) => r.role === 'admin')) {
      return { kind: 'all' };
    }

    const candidateDeptIds = new Set<number>();
    let needTreeExpansion = false;
    let selfOnly = false;

    for (const r of roles) {
      if (r.dataScope === DATA_SCOPE.ALL) {
        return { kind: 'all' };
      }
      if (r.dataScope === DATA_SCOPE.CUSTOM) {
        for (const id of parseCsvArray(r.customDept)) {
          const num = Number(id);
          if (Number.isInteger(num)) candidateDeptIds.add(num);
        }
      } else if (r.dataScope === DATA_SCOPE.DEPT) {
        if (user.departmentId !== null) candidateDeptIds.add(user.departmentId);
      } else if (r.dataScope === DATA_SCOPE.DEPT_AND_CHILD) {
        if (user.departmentId !== null) candidateDeptIds.add(user.departmentId);
        needTreeExpansion = true;
      } else if (r.dataScope === DATA_SCOPE.SELF) {
        selfOnly = true;
      }
    }

    const deptIds = await this.filterAndExpandDepts(candidateDeptIds, needTreeExpansion);
    return { kind: 'filter', deptIds, selfOnly, userId: user.id };
  }

  /**
   * 过滤不存在/已删除的部门,并按需展开子孙部门
   *
   * 一次 findMany 全量部门 + 内存递归建子树,避免逐层 N+1 查询。
   */
  private async filterAndExpandDepts(
    candidateIds: Set<number>,
    expandChildren: boolean,
  ): Promise<number[]> {
    if (candidateIds.size === 0) return [];
    const departments = await this.prisma.department.findMany({
      where: { deleteTime: null },
      select: { id: true, parentId: true },
    });
    const activeIds = new Set(departments.map((d) => d.id));
    const result = new Set<number>([...candidateIds].filter((id) => activeIds.has(id)));

    if (expandChildren) {
      const childrenMap = new Map<number, number[]>();
      for (const d of departments) {
        const list = childrenMap.get(d.parentId) ?? [];
        list.push(d.id);
        childrenMap.set(d.parentId, list);
      }
      const stack = [...result];
      while (stack.length > 0) {
        const current = stack.pop() as number;
        for (const child of childrenMap.get(current) ?? []) {
          if (!result.has(child)) {
            result.add(child);
            stack.push(child);
          }
        }
      }
    }
    return [...result];
  }

  /** 构建"可见用户"条件:部门集合内 ∪ 本人(filter 档专用) */
  private buildVisibleUserCondition(
    scope: Extract<DataScopeResult, { kind: 'filter' }>,
  ): Prisma.UserWhereInput[] {
    const or: Prisma.UserWhereInput[] = [];
    if (scope.deptIds.length > 0) or.push({ departmentId: { in: scope.deptIds } });
    if (scope.selfOnly) or.push({ id: scope.userId });
    return or;
  }

  /** 生成 User 表的数据范围 where 片段 */
  buildUserWhere(scope: DataScopeResult): Prisma.UserWhereInput {
    if (scope.kind === 'all') return {};
    const or = this.buildVisibleUserCondition(scope);
    return or.length > 0 ? { OR: or } : { id: MATCH_NOTHING_ID };
  }

  /** 解析范围内可见用户 ID 集合 */
  private async resolveScopeUserIds(
    scope: Extract<DataScopeResult, { kind: 'filter' }>,
  ): Promise<number[]> {
    const or = this.buildVisibleUserCondition(scope);
    if (or.length === 0) return [];
    const users = await this.prisma.user.findMany({
      where: { deleteTime: null, OR: or },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  /**
   * 生成按"归属用户 ID 字段"过滤的 where 片段
   *
   * 返回 `Record<string, unknown>`,由调用方 `Object.assign` 合并进既有 where,
   * 兼容 OperationLog/Notice/UploadFile 三个模型的不同字段名。
   */
  async buildOwnerWhere(
    scope: DataScopeResult,
    userIdField: OwnerUserIdField,
  ): Promise<Record<string, unknown>> {
    if (scope.kind === 'all') return {};
    const ids = await this.resolveScopeUserIds(scope);
    if (ids.length === 0) return { [userIdField]: { in: [MATCH_NOTHING_ID] } };
    return { [userIdField]: { in: ids } };
  }

  /**
   * 生成登录日志的数据范围 where 片段
   *
   * LoginLog 只存 username(无 userId),先解析范围内用户的 username 集合再过滤。
   * 已知限制:用户改名前的历史日志无法与新 username 关联,存在匹配缺口(设计已接受)。
   */
  async buildLoginLogWhere(scope: DataScopeResult): Promise<Prisma.LoginLogWhereInput> {
    if (scope.kind === 'all') return {};
    const or = this.buildVisibleUserCondition(scope);
    if (or.length === 0) return { username: { in: [MATCH_NOTHING_USERNAME] } };
    const users = await this.prisma.user.findMany({
      where: { deleteTime: null, OR: or },
      select: { username: true },
    });
    const usernames = users.map((u) => u.username);
    return { username: { in: usernames.length > 0 ? usernames : [MATCH_NOTHING_USERNAME] } };
  }
}
```

- [ ] **Step 2: 新建全局模块 `src/common/data-scope.module.ts`**

```ts
/**
 * @file data-scope.module.ts
 * @description 全局数据权限模块 - 提供 DataScopeService 供业务模块注入
 */
import { Global, Module } from '@nestjs/common';
import { DataScopeService } from './services/data-scope.service';

@Global()
@Module({
  providers: [DataScopeService],
  exports: [DataScopeService],
})
export class DataScopeModule {}
```

- [ ] **Step 3: 注册到 AppModule**

`src/app.module.ts` 中在 `PrismaModule` 导入语句之后新增导入,并把 `DataScopeModule` 加入 `imports` 数组(放在 `PrismaModule` 之后):

```ts
import { PrismaModule } from './common/prisma.module';
import { DataScopeModule } from './common/data-scope.module';
```

```ts
  imports: [
    // ...既有项
    PrismaModule,
    DataScopeModule,
    // ...其余既有项
  ],
```

- [ ] **Step 4: 运行测试确认通过**

```bash
cd backend_nestjs && pnpm test data-scope
```

Expected: PASS,全部用例绿色。

- [ ] **Step 5: 类型检查**

```bash
cd backend_nestjs && pnpm check
```

Expected: 退出码 0。

- [ ] **Step 6: 提交**

```bash
git add backend_nestjs/src/common/services/data-scope.service.ts backend_nestjs/src/common/data-scope.module.ts backend_nestjs/src/app.module.ts
git commit -m "feat(nestjs): 数据权限范围解析服务与全局模块"
```

---

### Task 4: 角色接口支持 dataScope(TDD)

**Files:**
- Modify: `backend_nestjs/src/modules/role/dto/create-role.dto.ts`、`update-role.dto.ts`
- Modify: `backend_nestjs/src/modules/role/role.service.ts`
- Create: `backend_nestjs/src/modules/role/role.service.spec.ts`

- [ ] **Step 1: 写失败测试 `role.service.spec.ts`**

```ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { RoleService } from './role.service';

const createPrisma = () => ({
  role: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  department: { findMany: jest.fn() },
  user: { findFirst: jest.fn() },
  auth: { findMany: jest.fn() },
});

describe('RoleService 数据范围字段', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: RoleService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new RoleService(prisma as unknown as PrismaService);
  });

  it('创建角色默认数据范围为 1(全部),customDept 为空 CSV', async () => {
    prisma.role.create.mockResolvedValue({ id: 1 });
    await service.createRole({
      role: 'viewer',
      name: '访客',
      description: '只读',
    });
    expect(prisma.role.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ dataScope: 1, customDept: '' }),
    });
  });

  it('创建角色 dataScope=2 缺 customDept 时报 400', async () => {
    await expect(
      service.createRole({ role: 'x', name: 'x', description: 'x', dataScope: 2 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('创建角色 dataScope=2 含已删除部门时报 400', async () => {
    prisma.department.findMany.mockResolvedValue([{ id: 100 }]); // 101 已删,只返回 100
    await expect(
      service.createRole({
        role: 'x',
        name: 'x',
        description: 'x',
        dataScope: 2,
        customDept: [100, 101],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('创建角色 dataScope=2 合法时 customDept 存为 CSV', async () => {
    prisma.department.findMany.mockResolvedValue([{ id: 100 }, { id: 101 }]);
    prisma.role.create.mockResolvedValue({ id: 1 });
    await service.createRole({
      role: 'x',
      name: 'x',
      description: 'x',
      dataScope: 2,
      customDept: [100, 101],
    });
    expect(prisma.role.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ dataScope: 2, customDept: '100,101' }),
    });
  });

  it('编辑角色不传数据范围字段时保留原值', async () => {
    prisma.role.findFirst.mockResolvedValue({
      id: 5,
      dataScope: 3,
      customDept: '',
      deleteTime: null,
    });
    prisma.role.updateMany.mockResolvedValue({ count: 1 });
    await service.updateRole('5', { name: '新名称' });
    expect(prisma.role.updateMany).toHaveBeenCalledWith({
      where: { id: 5, deleteTime: null },
      data: expect.objectContaining({ name: '新名称', dataScope: 3, customDept: '' }),
    });
  });

  it('编辑角色切到非自定义范围时清空 customDept', async () => {
    prisma.role.findFirst.mockResolvedValue({
      id: 5,
      dataScope: 2,
      customDept: '100,101',
      deleteTime: null,
    });
    prisma.role.updateMany.mockResolvedValue({ count: 1 });
    await service.updateRole('5', { dataScope: 3 });
    expect(prisma.role.updateMany).toHaveBeenCalledWith({
      where: { id: 5, deleteTime: null },
      data: expect.objectContaining({ dataScope: 3, customDept: '' }),
    });
  });

  it('列表返回的 customDept 为数字数组', async () => {
    prisma.role.findMany.mockResolvedValue([
      { id: 1, dataScope: 2, customDept: '100,101' },
      { id: 2, dataScope: 1, customDept: '' },
    ]);
    prisma.role.count.mockResolvedValue(2);
    const result = await service.getRoleList({ pageNum: 1, pageSize: 10 });
    expect(result.data.list).toEqual([
      expect.objectContaining({ id: 1, customDept: [100, 101] }),
      expect.objectContaining({ id: 2, customDept: [] }),
    ]);
  });

  it('编辑不存在的角色仍抛 NotFoundException', async () => {
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(service.updateRole('99', { name: 'x' })).rejects.toThrow(NotFoundException);
  });
});
```

- [ ] **Step 2: 运行确认失败**

```bash
cd backend_nestjs && pnpm test role.service
```

Expected: FAIL(TS 编译错误:dataScope/customDept 不在 DTO 上)。

- [ ] **Step 3: 修改两个 DTO**

`create-role.dto.ts`:import 区补 `Max`;类尾部追加两个字段:

```ts
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
  Max,
  IsArray,
} from 'class-validator';
```

```ts
  /**
   * 数据范围
   *
   * 1=全部数据 2=自定义部门 3=本部门 4=本部门及以下 5=仅本人
   * 与若依对齐,默认 1(全部),存量行为不变
   */
  @ApiPropertyOptional({
    description: '数据范围:1全部 2自定义部门 3本部门 4本部门及以下 5仅本人',
    enum: [1, 2, 3, 4, 5],
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  dataScope?: number;

  /**
   * 自定义部门 ID 列表(dataScope=2 时必填)
   */
  @ApiPropertyOptional({ description: '自定义部门ID列表(dataScope=2时必填)', type: [Number] })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  customDept?: number[];
```

`update-role.dto.ts`:import 区补 `Max`,类尾部追加与上面完全相同的两个字段(ApiPropertyOptional 描述一致)。

- [ ] **Step 4: 修改 role.service.ts**

4.1 import 区新增:

```ts
import { DATA_SCOPE } from '../../common/constants/data-scope.constants';
```

4.2 类内新增私有校验/组装方法(放在构造函数之后):

```ts
  /**
   * 校验并组装数据范围字段
   *
   * 规则(与若依对齐):
   * - dataScope=2(自定义部门)时 customDept 必填非空
   * - customDept 中每个部门必须存在且未被软删除
   *
   * @param base 既有角色记录(编辑时传入,创建时传 null)
   * @param dto 含 dataScope/customDept 的提交数据
   * @returns 最终落库值
   */
  private async resolveDataScopeFields(
    base: { dataScope: number; customDept: string } | null,
    dto: { dataScope?: number; customDept?: number[] },
  ): Promise<{ dataScope: number; customDept: string }> {
    const dataScope = dto.dataScope ?? base?.dataScope ?? DATA_SCOPE.ALL;
    let deptIds: number[];
    if (dataScope !== DATA_SCOPE.CUSTOM) {
      deptIds = [];
    } else if (dto.customDept !== undefined) {
      deptIds = dto.customDept;
    } else if (base) {
      deptIds = parseCsvArray(base.customDept).map(Number);
    } else {
      deptIds = [];
    }

    if (dataScope === DATA_SCOPE.CUSTOM) {
      if (deptIds.length === 0) {
        throw new BadRequestException('自定义数据范围时必须选择部门');
      }
      const uniqueIds = Array.from(new Set(deptIds));
      const departments = await this.prisma.department.findMany({
        where: { id: { in: uniqueIds }, deleteTime: null },
        select: { id: true },
      });
      if (departments.length !== uniqueIds.length) {
        throw new BadRequestException('自定义部门中包含不存在或已删除的部门');
      }
    }

    return { dataScope, customDept: toCsvArray(deptIds) };
  }
```

4.3 `createRole`:在 `const useProTable = ...` 之前加一行,`prisma.role.create` 的 data 中追加两个字段:

```ts
    const scopeFields = await this.resolveDataScopeFields(null, createRoleDto);
```

data 对象末尾追加:

```ts
        dataScope: scopeFields.dataScope,
        customDept: scopeFields.customDept,
```

4.4 `getRoleList`:查询后做 CSV → 数组转换(`list` 变量替换为映射结果):

```ts
    const rows = await this.prisma.role.findMany({
      where,
      skip: (pageNum - 1) * pageSize,
      take: pageSize,
      orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
    });
    const total = await this.prisma.role.count({ where });

    const list = rows.map((r) => ({
      ...r,
      // customDept CSV 对外还原为数字数组(遵循 simple-array 对外返回数组的约定)
      customDept: parseCsvArray(r.customDept).map(Number),
    }));
```

返回体 `data: { list, total, pageNum, pageSize }` 不变。

4.5 `updateRole`:在角色存在性检查之后新增(注意 `role` 变量即 findFirst 结果,含 dataScope/customDept):

```ts
    // 校验并组装数据范围字段(未传时回写原值,等价于不变更)
    const scopeFields = await this.resolveDataScopeFields(role, updateRoleDto);
```

并在 `updateData` 组装末尾追加:

```ts
    updateData.dataScope = scopeFields.dataScope;
    updateData.customDept = scopeFields.customDept;
```

- [ ] **Step 5: 运行测试确认通过**

```bash
cd backend_nestjs && pnpm test role.service
```

Expected: PASS。

- [ ] **Step 6: 类型检查 + 提交**

```bash
cd backend_nestjs && pnpm check
git add backend_nestjs/src/modules/role
git commit -m "feat(nestjs): 角色接口支持数据范围配置"
```

---

### Task 5: 用户列表接入数据范围

**Files:**
- Modify: `backend_nestjs/src/modules/user/user.service.ts`
- Modify: `backend_nestjs/src/modules/user/user.controller.ts`
- Modify: `backend_nestjs/src/modules/user/user.service.spec.ts`

- [ ] **Step 1: spec 增加失败用例**

在 `user.service.spec.ts` 的 `createPrisma` 之后新增 scope mock 工厂,并调整 `beforeEach`:

```ts
import { DataScopeService } from '../../common/services/data-scope.service';

const createDataScope = () => ({
  resolveScope: jest.fn().mockResolvedValue({ kind: 'all' }),
  buildUserWhere: jest.fn().mockReturnValue({}),
  buildOwnerWhere: jest.fn().mockResolvedValue({}),
  buildLoginLogWhere: jest.fn().mockResolvedValue({}),
});
```

```ts
  let prisma: ReturnType<typeof createPrisma>;
  let dataScope: ReturnType<typeof createDataScope>;
  let service: UserService;

  beforeEach(() => {
    prisma = createPrisma();
    dataScope = createDataScope();
    service = new UserService(
      prisma as unknown as PrismaService,
      dataScope as unknown as DataScopeService,
    );
  });
```

追加用例(与既有用例平级):

```ts
  it('数据范围为 filter 时用户列表按部门与本人过滤', async () => {
    dataScope.resolveScope.mockResolvedValue({
      kind: 'filter',
      deptIds: [1, 2],
      selfOnly: true,
      userId: 9,
    });
    dataScope.buildUserWhere.mockReturnValue({
      OR: [{ departmentId: { in: [1, 2] } }, { id: 9 }],
    });
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(0);

    await service.getUserList({ pageNum: 1, pageSize: 10 }, '9');

    expect(dataScope.resolveScope).toHaveBeenCalledWith('9');
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          OR: [{ departmentId: { in: [1, 2] } }, { id: 9 }],
        }),
      }),
    );
  });
```

- [ ] **Step 2: 运行确认失败**

```bash
cd backend_nestjs && pnpm test user.service
```

Expected: FAIL(UserService 构造参数不匹配的 TS 编译错误)。

- [ ] **Step 3: 修改 user.service.ts**

3.1 import 区新增:

```ts
import { DataScopeService } from '../../common/services/data-scope.service';
```

3.2 构造函数:

```ts
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScopeService: DataScopeService,
  ) {}
```

3.3 `getUserList` 签名与 where 合并(其余筛选逻辑不动):

```ts
  async getUserList(query: UserListQueryDto, userId: string) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;

    const where: Prisma.UserWhereInput = { deleteTime: null };
    // ...既有筛选 if 不变...

    // 数据权限:按当前用户的数据范围过滤可见用户(设计见 docs/superpowers/specs/2026-12-05-data-scope-design.md)
    const scope = await this.dataScopeService.resolveScope(userId);
    Object.assign(where, this.dataScopeService.buildUserWhere(scope));
```

- [ ] **Step 4: 修改 user.controller.ts**

`getUserList` 路由(文件已导入 `CurrentUser` 与 `JwtPayload`,直接用):

```ts
  @Get()
  @ApiOperation({ summary: '获取用户列表' })
  async getUserList(@Query() query: UserListQueryDto, @CurrentUser() user: JwtPayload) {
    return this.userService.getUserList(query, user.sub);
  }
```

- [ ] **Step 5: 运行测试与类型检查**

```bash
cd backend_nestjs && pnpm test user.service && pnpm check
```

Expected: 全部 PASS、check 退出码 0。

- [ ] **Step 6: 提交**

```bash
git add backend_nestjs/src/modules/user
git commit -m "feat(nestjs): 用户列表接入数据权限"
```

---

### Task 6: 登录日志/操作日志接入数据范围

**Files:**
- Modify: `backend_nestjs/src/modules/log/log.service.ts`
- Modify: `backend_nestjs/src/modules/log/log.controller.ts`

- [ ] **Step 1: 修改 log.service.ts**

1.1 import 区新增:

```ts
import { DataScopeService } from '../../common/services/data-scope.service';
```

1.2 构造函数:

```ts
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScopeService: DataScopeService,
  ) {}
```

1.3 `getLoginLogs(options: LoginLogQueryDto, userId: string)`:签名加参数,在 `const where: Prisma.LoginLogWhereInput = {...}` 之后、`Promise.all` 之前插入:

```ts
    // 数据权限:仅可见范围内用户的登录日志(LoginLog 无 userId,按 username 集合过滤)
    const scope = await this.dataScopeService.resolveScope(userId);
    Object.assign(where, await this.dataScopeService.buildLoginLogWhere(scope));
```

1.4 `getOperationLogs(options: OperationLogQueryDto, userId: string)`:同位置插入:

```ts
    // 数据权限:仅可见范围内用户的操作日志
    const scope = await this.dataScopeService.resolveScope(userId);
    Object.assign(where, await this.dataScopeService.buildOwnerWhere(scope, 'userId'));
```

注意:两处 `Object.assign` 之后才执行 `Promise.all` 的 `findMany/count`,二者共用同一 where。

- [ ] **Step 2: 修改 log.controller.ts**

两个列表路由加 `@CurrentUser()` 并传 `user.sub`(该文件已导入 `CurrentUser` 与 `JwtPayload`):

```ts
  @Get('login')
  @ApiOperation({ summary: '分页查询登录日志' })
  async getLoginLogs(@Query() query: LoginLogQueryDto, @CurrentUser() user: JwtPayload) {
    const result = await this.logService.getLoginLogs(query, user.sub);
    return { code: 200, message: '获取成功', data: result };
  }
```

```ts
  @Get('operation')
  @ApiOperation({ summary: '分页查询操作日志' })
  async getOperationLogs(@Query() query: OperationLogQueryDto, @CurrentUser() user: JwtPayload) {
    const result = await this.logService.getOperationLogs(query, user.sub);
    return { code: 200, message: '获取成功', data: result };
  }
```

- [ ] **Step 3: 验证并提交**

```bash
cd backend_nestjs && pnpm check && pnpm test
git add backend_nestjs/src/modules/log
git commit -m "feat(nestjs): 登录日志与操作日志接入数据权限"
```

Expected: check 退出码 0,既有测试全部 PASS。

---

### Task 7: 公告列表接入数据范围

**Files:**
- Modify: `backend_nestjs/src/modules/notice/notice.service.ts`、`notice.controller.ts`、`notice.service.spec.ts`

- [ ] **Step 1: spec 增加失败用例**

`notice.service.spec.ts` 按与 Task 5 相同的模式改造:新增 `createDataScope` 工厂(import `DataScopeService`),`beforeEach` 构造 `new NoticeService(prisma, dataScope)`;已有用例中对 `getNoticeList` 的既有调用补第二参数 `'1'`(mock 默认 `resolveScope` 返回 all,行为不变)。追加用例:

```ts
  it('管理端公告列表按数据范围过滤 publisherId', async () => {
    dataScope.resolveScope.mockResolvedValue({ kind: 'filter', deptIds: [1], selfOnly: false, userId: 9 });
    dataScope.buildOwnerWhere.mockResolvedValue({ publisherId: { in: [3, 4] } });
    prisma.notice.findMany.mockResolvedValue([]);
    prisma.notice.count.mockResolvedValue(0);

    await service.getNoticeList({ pageNum: 1, pageSize: 10 }, '9');

    expect(dataScope.buildOwnerWhere).toHaveBeenCalledWith(
      { kind: 'filter', deptIds: [1], selfOnly: false, userId: 9 },
      'publisherId',
    );
    expect(prisma.notice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ deleteTime: null, publisherId: { in: [3, 4] } }),
      }),
    );
  });
```

- [ ] **Step 2: 运行确认失败**

```bash
cd backend_nestjs && pnpm test notice.service
```

Expected: FAIL(构造参数/参数个数编译错误)。

- [ ] **Step 3: 修改 notice.service.ts**

构造函数注入 `dataScopeService`(import 同前);`getNoticeList` 签名加 `userId: string`,where 构建之后插入:

```ts
    // 数据权限:管理端仅可见范围内用户发布的公告(公开接口 getPublicNotices 不过滤)
    const scope = await this.dataScopeService.resolveScope(userId);
    Object.assign(where, await this.dataScopeService.buildOwnerWhere(scope, 'publisherId'));
```

- [ ] **Step 4: 修改 notice.controller.ts**

管理端列表路由 `@Get()` 加当前用户(该文件已导入 `CurrentUser` 与 `JwtPayload`):

```ts
  @Get()
  @ApiOperation({ summary: '分页查询公告列表' })
  async getNoticeList(@Query() query: NoticeListQueryDto, @CurrentUser() user: JwtPayload) {
    return this.noticeService.getNoticeList(query, user.sub);
  }
```

`/public` 两个接口保持不动。

- [ ] **Step 5: 验证并提交**

```bash
cd backend_nestjs && pnpm test notice.service && pnpm check
git add backend_nestjs/src/modules/notice
git commit -m "feat(nestjs): 管理端公告列表接入数据权限"
```

---

### Task 8: 文件列表接入数据范围

**Files:**
- Modify: `backend_nestjs/src/modules/upload/upload-file.service.ts`、`file.controller.ts`、`upload-file.service.spec.ts`

- [ ] **Step 1: spec 增加失败用例**

与 Task 5/7 相同模式改造 `upload-file.service.spec.ts`(新增 `createDataScope` 工厂,`beforeEach` 双参数构造);追加用例:

```ts
  it('文件列表按数据范围过滤 uploaderId', async () => {
    dataScope.resolveScope.mockResolvedValue({ kind: 'filter', deptIds: [1], selfOnly: true, userId: 9 });
    dataScope.buildOwnerWhere.mockResolvedValue({ uploaderId: { in: [9] } });
    prisma.uploadFile.findMany.mockResolvedValue([]);
    prisma.uploadFile.count.mockResolvedValue(0);

    await service.getFileList({ pageNum: 1, pageSize: 10 }, '9');

    expect(dataScope.buildOwnerWhere).toHaveBeenCalledWith(
      { kind: 'filter', deptIds: [1], selfOnly: true, userId: 9 },
      'uploaderId',
    );
    expect(prisma.uploadFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ deleteTime: null, uploaderId: { in: [9] } }),
      }),
    );
  });
```

- [ ] **Step 2: 运行确认失败**

```bash
cd backend_nestjs && pnpm test upload-file
```

- [ ] **Step 3: 修改 upload-file.service.ts 与 file.controller.ts**

service:注入 `dataScopeService`;`getFileList(query: FileListQueryDto, userId: string)`,where 构建之后插入:

```ts
    // 数据权限:仅可见范围内用户上传的文件
    const scope = await this.dataScopeService.resolveScope(userId);
    Object.assign(where, await this.dataScopeService.buildOwnerWhere(scope, 'uploaderId'));
```

controller(`file.controller.ts`,需补 import `CurrentUser` 与 `JwtPayload`):

```ts
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/response.interface';
```

```ts
  @Get()
  @ApiOperation({ summary: '获取文件列表' })
  getFileList(@Query() query: FileListQueryDto, @CurrentUser() user: JwtPayload) {
    return this.uploadFileService.getFileList(query, user.sub);
  }
```

- [ ] **Step 4: 验证并提交**

```bash
cd backend_nestjs && pnpm test upload-file && pnpm check
git add backend_nestjs/src/modules/upload
git commit -m "feat(nestjs): 文件列表接入数据权限"
```

---

### Task 9: 前端类型与角色表单

**Files:**
- Modify: `fronted_vite/src/api/interface/index.ts`(System 命名空间 BaseRole,约 266-276 行)
- Modify: `fronted_vite/src/views/system/roleManage/components/RoleDrawer.vue`(整文件重写)
- Modify: `fronted_vite/src/views/system/roleManage/index.vue`

- [ ] **Step 1: BaseRole 接口加字段**

```ts
  export interface BaseRole {
    role: string;
    name: string;
    sort: number;
    description?: string;
    status: boolean;
    useProTable: string[];
    authButton: string[];
    useMenus: string[];
    /** 数据范围:1全部 2自定义部门 3本部门 4本部门及以下 5仅本人 */
    dataScope?: number;
    /** 自定义部门 ID 列表(dataScope=2 时生效) */
    customDept?: number[];
  }
```

- [ ] **Step 2: 重写 RoleDrawer.vue**

完整新内容(原文件 89 行,基于其结构扩展):

```vue
<template>
  <el-drawer v-model="drawerVisible" :destroy-on-close="true" size="450px" :title="`${drawerProps.title}角色`">
    <el-form ref="ruleFormRef" label-width="110px" label-suffix=" :" :rules="rules" :disabled="drawerProps.isView"
      :model="drawerProps.row" :hide-required-asterisk="drawerProps.isView">
      <el-form-item label="名称" prop="name">
        <el-input v-model="drawerProps.row!.name" placeholder="请填写名称" clearable></el-input>
      </el-form-item>
      <el-form-item label="角色" prop="role">
        <el-input v-model="drawerProps.row!.role" placeholder="请填写角色" clearable></el-input>
      </el-form-item>
      <el-form-item label="描述" prop="description" v-if="drawerProps.title === '新增'">
        <el-input v-model="drawerProps.row!.description" placeholder="请描述" clearable></el-input>
      </el-form-item>
      <el-form-item label="角色状态" prop="status">
        <el-radio-group v-model="drawerProps.row!.status">
          <el-radio :value="true">正常</el-radio>
          <el-radio :value="false">禁用</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="数据权限" prop="dataScope">
        <el-select v-model="drawerProps.row!.dataScope" placeholder="请选择数据范围">
          <el-option v-for="item in DATA_SCOPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item v-if="drawerProps.row!.dataScope === DATA_SCOPE_CUSTOM" label="自定义部门" prop="customDept">
        <el-tree-select v-model="drawerProps.row!.customDept" :data="departmentTree" multiple check-strictly
          show-checkbox node-key="id" :props="{ label: 'name', children: 'children', value: 'id' }"
          style="width: 100%" placeholder="请选择部门" />
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input v-model="drawerProps.row!.sort" placeholder="请输入排序" clearable></el-input>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button v-show="!drawerProps.isView" type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="RoleDrawer">
import { ref, reactive } from "vue";
import { ElMessage, type FormInstance } from "element-plus";
import type { Role, Department } from "@/api/interface";
import { getDepartmentList } from "@/api/modules/system";

// 数据范围选项(与后端 DATA_SCOPE 常量对齐)
const DATA_SCOPE_OPTIONS = [
  { label: "全部数据", value: 1 },
  { label: "自定义部门", value: 2 },
  { label: "本部门", value: 3 },
  { label: "本部门及以下", value: 4 },
  { label: "仅本人", value: 5 }
];
const DATA_SCOPE_CUSTOM = 2;

const rules = reactive({
  name: [{ required: true, message: "请填写名称" }],
  role: [{ required: true, message: "请填写角色" }],
  description: [{ required: false, message: "请描述" }],
  sort: [{ required: false, message: "请填写排序" }],
  status: [{ required: true, message: "请选择状态" }],
  dataScope: [{ required: true, message: "请选择数据范围" }],
  customDept: [
    {
      validator: (_rule: unknown, value: number[] | undefined, callback: (error?: Error) => void) => {
        if (drawerProps.value.row.dataScope === DATA_SCOPE_CUSTOM && (!value || value.length === 0)) {
          callback(new Error("自定义数据范围时必须选择部门"));
        } else {
          callback();
        }
      },
      trigger: "change"
    }
  ]
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<Role.CreateRole>;
  api?: (params: never) => Promise<unknown>;
  getTableList?: () => void;
}

const drawerVisible = ref(false);
const drawerProps = ref<DrawerProps>({
  isView: false,
  title: "",
  row: {}
});

// 部门树数据(后端部门列表接口直接返回树形结构)
const departmentTree = ref<Department.DepartmentItem[]>([]);

const loadDepartmentTree = async () => {
  if (departmentTree.value.length > 0) return;
  const result = await getDepartmentList({ pageNum: 1, pageSize: 999 });
  departmentTree.value = result.data.list ?? [];
};

// 接收父组件传过来的参数
const acceptParams = async (params: DrawerProps) => {
  drawerProps.value = params;
  // 默认值:全部数据;customDept 保证为数组(el-tree-select 多选需要)
  drawerProps.value.row.dataScope = drawerProps.value.row.dataScope ?? 1;
  drawerProps.value.row.customDept = drawerProps.value.row.customDept ?? [];
  drawerVisible.value = true;
  if (!params.isView) {
    // 编辑自定义范围角色时需要部门树;提前加载避免切换下拉时闪烁
    loadDepartmentTree().catch(() => ElMessage.error("部门数据加载失败"));
  }
};

// 提交数据(新增/编辑)
const ruleFormRef = ref<FormInstance>();
const handleSubmit = () => {
  ruleFormRef.value!.validate(async (valid) => {
    if (valid) {
      try {
        await drawerProps.value.api!(drawerProps.value.row as never);
        ElMessage.success({ message: `${drawerProps.value.title}角色成功！` });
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

- [ ] **Step 3: roleManage/index.vue 修改**

3.1 `openDrawer` 的 rowData 保证默认值:

```ts
const openDrawer = (title: string, row: Partial<Role.RoleItem> = {}) => {
  const baseRow: Partial<Role.RoleItem> = { dataScope: 1, customDept: [], ...row };
  const rowData = title === "编辑" ? baseRow : { dataScope: 1, customDept: [] as number[] };
  // ...params 组装不变,row: rowData
};
```

3.2 columns 数组在"状态"列之后插入数据权限列(enum 由 ProTable 渲染为 tag):

```ts
  {
    prop: "dataScope",
    label: "数据权限",
    enum: [
      { label: "全部数据", value: 1 },
      { label: "自定义部门", value: 2 },
      { label: "本部门", value: 3 },
      { label: "本部门及以下", value: 4 },
      { label: "仅本人", value: 5 }
    ]
  },
```

- [ ] **Step 4: 前端检查**

```bash
cd fronted_vite && pnpm check
```

Expected: 退出码 0。

- [ ] **Step 5: 提交**

```bash
git add fronted_vite/src/api/interface/index.ts fronted_vite/src/views/system/roleManage
git commit -m "feat(frontend): 角色管理支持数据范围配置"
```

---

### Task 10: 全量验证与文档更新

**Files:**
- Modify: `README.md`(已实现功能清单)

- [ ] **Step 1: 后端全量验证**

```bash
cd backend_nestjs
pnpm check
pnpm build
pnpm test
```

Expected: 三条全部成功,测试无失败用例。

- [ ] **Step 2: 前端全量验证**

```bash
cd fronted_vite
pnpm check
pnpm build
```

Expected: 全部成功。

- [ ] **Step 3: 更新 README 已实现功能**

在"已实现功能"的组织管理条目下补充一条:

```markdown
- **数据权限**：角色可配置数据范围（全部/自定义部门/本部门/本部门及以下/仅本人），用户、登录日志、操作日志、公告、文件列表按范围过滤
```

- [ ] **Step 4: 提交文档**

```bash
git add README.md
git commit -m "docs: 数据权限功能说明"
```

- [ ] **Step 5: 人工联调项说明(不能自动化,向用户汇报)**

- 启动前后端后,用不同 dataScope 的角色登录,验证 5 个列表的过滤效果
- 验证角色抽屉"自定义部门"部门树交互与保存
- 验证 ID=1/admin 角色看到全量数据
