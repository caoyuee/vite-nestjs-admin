import { SetMetadata } from '@nestjs/common';

export const MENU_KEY = 'require_menu';

/**
 * 标记接口所需的菜单可见性(routeName,任一满足即放行)
 *
 * 用于列表/详情查询接口:当前用户角色的 useMenus 须包含该菜单。
 * 标识与菜单表的 name(路由名称)一致,如 userManage。
 * 由 PermissionsGuard 在 JWT 认证后校验;未标注的接口不校验。
 */
export const RequireMenu = (...menus: string[]) => SetMetadata(MENU_KEY, menus);
