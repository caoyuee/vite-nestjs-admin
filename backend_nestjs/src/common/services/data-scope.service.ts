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
import { TokenStoreService } from './token-store.service';
import { parseCsvArray } from '../../utils/prisma-array.util';
import { DATA_SCOPE, DataScopeResult } from '../constants/data-scope.constants';

/** 可挂数据范围的"归属用户 ID"字段(OperationLog.userId / Notice.publisherId / UploadFile.uploaderId) */
export type OwnerUserIdField = 'userId' | 'publisherId' | 'uploaderId';

/** 空范围的防御性条件:ID -1 / 空用户名匹配不到任何记录 */
const MATCH_NOTHING_ID = -1;
const MATCH_NOTHING_USERNAME = '';

@Injectable()
export class DataScopeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenStore: TokenStoreService,
  ) {}

  /**
   * 解析用户的数据范围
   *
   * @param userId 当前登录用户 ID(JWT sub),内部查库取最新 roles/departmentId,不信任 token 旧值
   * @returns 范围结果
   * @throws {NotFoundException} 用户不存在
   */
  async resolveScope(userId: string): Promise<DataScopeResult> {
    // 缓存优先:命中直接返回(角色/用户变更时失效,另有短 TTL 兜底)
    const cached = await this.tokenStore.getDataScopeCache(userId);
    if (cached) {
      return cached as DataScopeResult;
    }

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

    const deptIds = await this.filterAndExpandDepts(
      candidateDeptIds,
      needTreeExpansion,
    );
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
    const result = new Set<number>(
      [...candidateIds].filter((id) => activeIds.has(id)),
    );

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
    if (scope.deptIds.length > 0)
      or.push({ departmentId: { in: scope.deptIds } });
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
  async buildLoginLogWhere(
    scope: DataScopeResult,
  ): Promise<Prisma.LoginLogWhereInput> {
    if (scope.kind === 'all') return {};
    const or = this.buildVisibleUserCondition(scope);
    if (or.length === 0) return { username: { in: [MATCH_NOTHING_USERNAME] } };
    const users = await this.prisma.user.findMany({
      where: { deleteTime: null, OR: or },
      select: { username: true },
    });
    const usernames = users.map((u) => u.username);
    return {
      username: {
        in: usernames.length > 0 ? usernames : [MATCH_NOTHING_USERNAME],
      },
    };
  }
}
