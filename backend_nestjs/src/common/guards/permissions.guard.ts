/**
 * @file permissions.guard.ts
 * @description 权限守卫 - 接口级按钮权限与菜单可见性校验(JWT 认证之后执行)
 *
 * 使用方式:控制器上 `@UseGuards(JwtAuthGuard, PermissionsGuard)`(顺序不能颠倒,
 * JWT 先设置 request.user):
 * - 方法上 `@RequirePermission('system:user:delete')` 校验按钮权限(写操作)
 * - 方法上 `@RequireMenu('userManage')` 校验菜单可见性(列表查询)
 * - 两者可同时使用
 *
 * 规则:
 * - 未标注装饰器的接口不校验
 * - 用户 ID=1 或 admin 角色豁免全部校验
 * - 按钮权限:汇总用户全部角色的 authButton → auth 表 permission 集合 → 任一满足即放行
 * - 菜单可见性:汇总用户全部角色的 useMenus + 按钮权限挂载菜单 → routeName 集合 → 任一满足
 * - 不通过返回 403
 * - 权限结果走 Redis 缓存(角色授权/按钮变更时失效,另有短 TTL 兜底)
 */

import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSION_KEY } from '../decorators/require-permission.decorator';
import { MENU_KEY } from '../decorators/require-menu.decorator';
import { PrismaService } from '../services/prisma.service';
import { TokenStoreService } from '../services/token-store.service';
import { parseCsvArray } from '../../utils/prisma-array.util';
import type { Request } from 'express';
import type { JwtPayload } from '../interfaces/response.interface';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly tokenStore: TokenStoreService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // 支持方法级覆盖类级（与 @Public 的读取方式一致）
    const required = this.reflector.getAllAndOverride<string[]>(
      PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredMenus = this.reflector.getAllAndOverride<string[]>(MENU_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    // 两个标记都不存在时无需校验
    if (
      (!required || required.length === 0) &&
      (!requiredMenus || requiredMenus.length === 0)
    ) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user as JwtPayload | undefined;
    if (!user?.sub) {
      throw new ForbiddenException('没有操作权限');
    }

    // 超管豁免:ID=1
    if (Number(user.sub) === 1) {
      return true;
    }

    const dbUser = await this.prisma.user.findFirst({
      where: { id: Number(user.sub), deleteTime: null },
      select: { id: true, roles: true },
    });
    if (!dbUser) {
      throw new ForbiddenException('没有操作权限');
    }

    const roleIds = parseCsvArray(dbUser.roles)
      .map(Number)
      .filter((id) => Number.isInteger(id));
    const roles = roleIds.length
      ? await this.prisma.role.findMany({
          where: { id: { in: roleIds }, status: true, deleteTime: null },
          select: { role: true, authButton: true, useMenus: true },
        })
      : [];

    // admin 角色豁免(双保险)
    if (roles.some((r) => r.role === 'admin')) {
      return true;
    }

    // 权限缓存优先:命中时直接使用缓存集合
    const cached = await this.tokenStore.getPermissionCache(user.sub);
    let buttonPermissions: string[] = cached?.permissions ?? [];
    let accessibleMenus: string[] = cached?.useMenus ?? [];

    // 未命中时查库:authButton → auth.permission;useMenus 与按钮挂载菜单 → menu.routeName
    if (!cached) {
      const authIds = Array.from(
        new Set(
          roles
            .flatMap((r) => parseCsvArray(r.authButton))
            .map(Number)
            .filter((id) => Number.isInteger(id)),
        ),
      );
      const buttonAuthRows = authIds.length
        ? await this.prisma.auth.findMany({
            where: { id: { in: authIds }, deleteTime: null },
          })
        : [];
      buttonPermissions = buttonAuthRows.map((p) => p.permission);

      const roleMenuIds = Array.from(
        new Set(
          roles
            .flatMap((r) => parseCsvArray(r.useMenus))
            .map(Number)
            .filter((id) => Number.isInteger(id)),
        ),
      );
      const permMenuIds = Array.from(
        new Set(
          buttonAuthRows
            .map((p) => p.menuId)
            .filter((id): id is number => typeof id === 'number'),
        ),
      );
      const menuIds = Array.from(new Set([...roleMenuIds, ...permMenuIds]));
      const menuRows = menuIds.length
        ? await this.prisma.menu.findMany({
            where: { id: { in: menuIds }, deleteTime: null, status: true },
            select: { name: true },
          })
        : [];
      const menuNameSet = new Set(menuRows.map((m) => m.name));
      accessibleMenus = Array.from(menuNameSet);

      await this.tokenStore.setPermissionCache(user.sub, {
        permissions: buttonPermissions,
        useMenus: accessibleMenus,
      });
    }

    const permSet = new Set(buttonPermissions);
    const menuNameSet = new Set(accessibleMenus);

    // 按钮权限校验
    if (required && required.length > 0) {
      const ok = required.some((p) => permSet.has(p));
      if (!ok) {
        throw new ForbiddenException('没有操作权限');
      }
    }

    // 菜单可见性校验
    if (requiredMenus && requiredMenus.length > 0) {
      const menuOk = requiredMenus.some((m) => menuNameSet.has(m));
      if (!menuOk) {
        throw new ForbiddenException('没有访问该页面的权限');
      }
    }

    return true;
  }
}
