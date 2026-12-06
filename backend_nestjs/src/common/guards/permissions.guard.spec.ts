import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { PermissionsGuard } from './permissions.guard';

const PERMISSION = 'require_permission';
const MENU = 'require_menu';

/** 构造 ExecutionContext mock:仅提供 switchToHttp().getRequest 与 Reflector 元数据读取 */
const createContext = (user: unknown, meta: Record<string, unknown> = {}) => {
  const request = { user };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => null,
    getClass: () => null,
  } as never;
};

/** Reflector mock:按 KEY 返回元数据 */
const createReflector = (meta: Record<string, unknown>) =>
  ({ getAllAndOverride: jest.fn((key: string) => meta[key]) }) as never;

const createPrisma = () => ({
  user: { findFirst: jest.fn() },
  role: { findMany: jest.fn() },
  auth: { findMany: jest.fn() },
  menu: { findMany: jest.fn() },
});

const createTokenStore = () => ({
  getPermissionCache: jest.fn().mockResolvedValue(null),
  setPermissionCache: jest.fn().mockResolvedValue(undefined),
});

/** 构造守卫实例 */
const buildGuard = (
  prisma: ReturnType<typeof createPrisma>,
  meta: Record<string, unknown>,
  tokenStore: ReturnType<typeof createTokenStore> = createTokenStore(),
) =>
  new PermissionsGuard(
    createReflector(meta),
    prisma as never,
    tokenStore as never,
  );

describe('PermissionsGuard', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let guard: PermissionsGuard;

  beforeEach(() => {
    prisma = createPrisma();
    guard = buildGuard(prisma, {});
  });

  it('未标注装饰器的接口直接放行', async () => {
    await expect(guard.canActivate(createContext({ sub: '9' }))).resolves.toBe(
      true,
    );
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('用户 ID=1 豁免全部权限', async () => {
    guard = buildGuard(prisma, {
      [PERMISSION]: ['system:user:delete'],
    });
    prisma.user.findFirst.mockResolvedValue({ id: 1, roles: '' });

    await expect(guard.canActivate(createContext({ sub: '1' }))).resolves.toBe(
      true,
    );
    expect(prisma.role.findMany).not.toHaveBeenCalled();
  });

  it('admin 角色豁免全部权限', async () => {
    guard = buildGuard(prisma, {
      [PERMISSION]: ['system:user:delete'],
    });
    prisma.user.findFirst.mockResolvedValue({ id: 2, roles: '3' });
    prisma.role.findMany.mockResolvedValue([
      { role: 'admin', authButton: '', useMenus: '' },
    ]);

    await expect(guard.canActivate(createContext({ sub: '2' }))).resolves.toBe(
      true,
    );
  });

  it('角色拥有所需按钮权限时放行', async () => {
    guard = buildGuard(prisma, {
      [PERMISSION]: ['system:user:delete'],
    });
    prisma.user.findFirst.mockResolvedValue({ id: 5, roles: '2' });
    prisma.role.findMany.mockResolvedValue([
      { role: 'editor', authButton: '3', useMenus: '' },
    ]);
    prisma.auth.findMany.mockResolvedValue([
      { permission: 'system:user:delete' },
    ]);

    await expect(guard.canActivate(createContext({ sub: '5' }))).resolves.toBe(
      true,
    );
  });

  it('角色缺少按钮权限时抛 403', async () => {
    guard = buildGuard(prisma, {
      [PERMISSION]: ['system:user:delete'],
    });
    prisma.user.findFirst.mockResolvedValue({ id: 5, roles: '2' });
    prisma.role.findMany.mockResolvedValue([
      { role: 'editor', authButton: '3', useMenus: '' },
    ]);
    prisma.auth.findMany.mockResolvedValue([
      { permission: 'system:user:edit' },
    ]);

    await expect(
      guard.canActivate(createContext({ sub: '5' })),
    ).rejects.toThrow('没有操作权限');
  });

  it('多个按钮权限标识任一满足即放行', async () => {
    guard = buildGuard(prisma, {
      [PERMISSION]: ['system:user:delete', 'system:user:export'],
    });
    prisma.user.findFirst.mockResolvedValue({ id: 5, roles: '2' });
    prisma.role.findMany.mockResolvedValue([
      { role: 'editor', authButton: '5', useMenus: '' },
    ]);
    prisma.auth.findMany.mockResolvedValue([
      { permission: 'system:user:export' },
    ]);

    await expect(guard.canActivate(createContext({ sub: '5' }))).resolves.toBe(
      true,
    );
  });

  describe('菜单可见性校验', () => {
    it('角色的 useMenus 包含所需菜单时放行', async () => {
      guard = buildGuard(prisma, { [MENU]: ['userManage'] });
      prisma.user.findFirst.mockResolvedValue({ id: 5, roles: '2' });
      prisma.role.findMany.mockResolvedValue([
        { role: 'editor', authButton: '', useMenus: '4' },
      ]);
      prisma.menu.findMany.mockResolvedValue([{ name: 'userManage' }]);

      await expect(
        guard.canActivate(createContext({ sub: '5' })),
      ).resolves.toBe(true);
      expect(prisma.menu.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleteTime: null,
            status: true,
          }),
        }),
      );
    });

    it('useMenus 不含所需菜单时抛 403', async () => {
      guard = buildGuard(prisma, { [MENU]: ['roleManage'] });
      prisma.user.findFirst.mockResolvedValue({ id: 5, roles: '2' });
      prisma.role.findMany.mockResolvedValue([
        { role: 'editor', authButton: '', useMenus: '4' },
      ]);
      prisma.menu.findMany.mockResolvedValue([{ name: 'userManage' }]);

      await expect(
        guard.canActivate(createContext({ sub: '5' })),
      ).rejects.toThrow('没有访问该页面的权限');
    });

    it('按钮权限与菜单可见性组合时需同时满足', async () => {
      guard = buildGuard(prisma, {
        [PERMISSION]: ['system:user:edit'],
        [MENU]: ['userManage'],
      });
      // 按钮权限满足,菜单不满足 → 403
      prisma.user.findFirst.mockResolvedValue({ id: 5, roles: '2' });
      prisma.role.findMany.mockResolvedValue([
        { role: 'editor', authButton: '3', useMenus: '' },
      ]);
      prisma.auth.findMany.mockResolvedValue([
        { permission: 'system:user:edit' },
      ]);
      prisma.menu.findMany.mockResolvedValue([]);

      await expect(
        guard.canActivate(createContext({ sub: '5' })),
      ).rejects.toThrow('没有访问该页面的权限');
    });
  });

  describe('权限缓存', () => {
    it('缓存命中时跳过角色/权限/菜单查库', async () => {
      const tokenStore = {
        getPermissionCache: jest.fn().mockResolvedValue({
          permissions: ['system:user:edit'],
          useMenus: ['userManage'],
        }),
        setPermissionCache: jest.fn().mockResolvedValue(undefined),
      };
      guard = buildGuard(
        prisma,
        { [PERMISSION]: ['system:user:edit'], [MENU]: ['userManage'] },
        tokenStore,
      );
      prisma.user.findFirst.mockResolvedValue({ id: 5, roles: '2' });
      // admin 豁免判断仍需查角色(仅 auth/menu 查询被缓存跳过)
      prisma.role.findMany.mockResolvedValue([
        { role: 'editor', authButton: '3', useMenus: '4' },
      ]);

      await expect(
        guard.canActivate(createContext({ sub: '5' })),
      ).resolves.toBe(true);
      expect(prisma.auth.findMany).not.toHaveBeenCalled();
      expect(prisma.menu.findMany).not.toHaveBeenCalled();
      expect(tokenStore.setPermissionCache).not.toHaveBeenCalled();
    });

    it('缓存未命中时查库并写缓存', async () => {
      const tokenStore = {
        getPermissionCache: jest.fn().mockResolvedValue(null),
        setPermissionCache: jest.fn().mockResolvedValue(undefined),
      };
      guard = buildGuard(
        prisma,
        { [PERMISSION]: ['system:user:edit'], [MENU]: ['userManage'] },
        tokenStore,
      );
      prisma.user.findFirst.mockResolvedValue({ id: 5, roles: '2' });
      prisma.role.findMany.mockResolvedValue([
        { role: 'editor', authButton: '3', useMenus: '4' },
      ]);
      prisma.auth.findMany.mockResolvedValue([
        { permission: 'system:user:edit', menuId: 4 },
      ]);
      prisma.menu.findMany.mockResolvedValue([{ name: 'userManage' }]);

      await expect(
        guard.canActivate(createContext({ sub: '5' })),
      ).resolves.toBe(true);

      expect(tokenStore.setPermissionCache).toHaveBeenCalledWith('5', {
        permissions: ['system:user:edit'],
        useMenus: ['userManage'],
      });
    });
  });
});
