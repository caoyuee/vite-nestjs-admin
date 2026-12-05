import { SetMetadata } from '@nestjs/common';

export const PERMISSION_KEY = 'require_permission';

/**
 * 标记接口所需按钮权限(任一满足即放行)
 *
 * 标识规范:模块:实体:动作,如 system:user:delete。
 * 由 PermissionsGuard 在 JWT 认证后校验;未标注的接口不校验。
 */
export const RequirePermission = (...permissions: string[]) =>
  SetMetadata(PERMISSION_KEY, permissions);
