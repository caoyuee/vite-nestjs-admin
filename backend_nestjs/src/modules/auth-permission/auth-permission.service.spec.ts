import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { AuthPermissionService } from './auth-permission.service';

const createPrisma = () => ({
  auth: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  menu: { findFirst: jest.fn() },
});

const createTokenStore = () => ({
  invalidateAllCaches: jest.fn().mockResolvedValue(undefined),
});

describe('AuthPermissionService CRUD', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: AuthPermissionService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new AuthPermissionService(
      prisma as unknown as PrismaService,
      { invalidateAllCaches: jest.fn() } as never,
    );
  });

  it('创建按钮权限:菜单不存在时报 400', async () => {
    prisma.auth.findFirst.mockResolvedValue(null);
    prisma.menu.findFirst.mockResolvedValue(null);

    await expect(
      service.createAuth({
        name: '用户新增',
        permission: 'system:user:add',
        menuId: 99,
      }),
    ).rejects.toThrow('所属菜单不存在');
    expect(prisma.auth.create).not.toHaveBeenCalled();
  });

  it('创建按钮权限:标识重复时报 400', async () => {
    prisma.auth.findFirst.mockResolvedValue({
      id: 1,
      permission: 'system:user:add',
    });
    prisma.menu.findFirst.mockResolvedValue({ id: 4 });

    await expect(
      service.createAuth({
        name: '用户新增',
        permission: 'system:user:add',
        menuId: 4,
      }),
    ).rejects.toThrow('权限标识已存在');
    expect(prisma.auth.create).not.toHaveBeenCalled();
  });

  it('创建按钮权限成功,type 默认 button', async () => {
    prisma.auth.findFirst.mockResolvedValue(null);
    prisma.menu.findFirst.mockResolvedValue({ id: 4 });
    prisma.auth.create.mockResolvedValue({ id: 1 });

    await service.createAuth({
      name: '用户新增',
      permission: 'system:user:add',
      menuId: 4,
    });

    expect(prisma.auth.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: '用户新增',
        permission: 'system:user:add',
        menuId: 4,
        type: 'button',
      }),
    });
  });

  it('编辑权限:标识与他人冲突时报 400(排除自身)', async () => {
    prisma.auth.findFirst.mockResolvedValue({ id: 1 });
    prisma.menu.findFirst.mockResolvedValue({ id: 4 });
    // permission 已被 id=9 占用
    prisma.auth.findFirst
      .mockResolvedValueOnce({ id: 1 }) // 原 auth 存在
      .mockResolvedValueOnce({ id: 9 }); // 新标识冲突

    await expect(
      service.updateAuth('5', { permission: 'system:user:delete', menuId: 4 }),
    ).rejects.toThrow('权限标识已存在');
  });

  it('删除权限:软删除', async () => {
    prisma.auth.findFirst.mockResolvedValue({ id: 3 });
    prisma.auth.updateMany.mockResolvedValue({ count: 1 });

    await service.deleteAuth('3');

    expect(prisma.auth.updateMany).toHaveBeenCalledWith({
      where: { id: 3, deleteTime: null },
      data: { deleteTime: expect.any(Date) },
    });
  });

  it('删除不存在的权限抛 404', async () => {
    prisma.auth.findFirst.mockResolvedValue(null);
    await expect(service.deleteAuth('99')).rejects.toThrow(NotFoundException);
  });
});
