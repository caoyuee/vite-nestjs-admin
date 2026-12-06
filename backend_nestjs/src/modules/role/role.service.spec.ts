import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { ExcelService } from '../../common/services/excel.service';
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
  menu: { findMany: jest.fn() },
});

describe('RoleService 数据范围字段', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: RoleService;

  beforeEach(() => {
    prisma = createPrisma();
    const excel = {
      exportToBuffer: jest.fn().mockResolvedValue(Buffer.from('xlsx-bytes')),
      readWorksheetRows: jest.fn().mockResolvedValue([]),
    };
    service = new RoleService(prisma as unknown as PrismaService, excel, {
      invalidateAllCaches: jest.fn().mockResolvedValue(undefined),
    } as never);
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
      service.createRole({
        role: 'x',
        name: 'x',
        description: 'x',
        dataScope: 2,
      }),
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
      data: expect.objectContaining({
        name: '新名称',
        dataScope: 3,
        customDept: '',
      }),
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

  it('列表返回的 useMenus/useProTable/authButton 为数组(编辑表单依赖)', async () => {
    prisma.role.findMany.mockResolvedValue([
      {
        id: 1,
        useMenus: '1,2,3',
        useProTable: '',
        authButton: '5,7',
        dataScope: 1,
        customDept: '',
      },
    ]);
    prisma.role.count.mockResolvedValue(1);
    const result = await service.getRoleList({ pageNum: 1, pageSize: 10 });

    const row = result.data.list[0];
    expect(row.useMenus).toEqual(['1', '2', '3']);
    expect(row.useProTable).toEqual([]);
    expect(row.authButton).toEqual(['5', '7']);
  });

  it('编辑不存在的角色仍抛 NotFoundException', async () => {
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(service.updateRole('99', { name: 'x' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('导出角色列表调用 Excel 生成', async () => {
    prisma.role.findMany.mockResolvedValue([
      {
        id: 1,
        role: 'admin',
        name: '管理员',
        status: true,
        dataScope: 1,
        customDept: '',
        createTime: new Date(),
      },
    ]);
    const result = await service.exportRoles({});
    expect(prisma.role.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deleteTime: null } }),
    );
    expect(result.buffer).toBeInstanceOf(Buffer);
    expect(result.filename).toContain('角色列表');
  });

  it('getRoleInfo 返回按菜单分组的 authButtonList', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 9,
      roles: '2',
      departmentId: 1,
      deleteTime: null,
    });
    prisma.role.findMany.mockResolvedValue([
      {
        id: 2,
        role: 'admin',
        status: true,
        useMenus: '',
        useProTable: '',
        authButton: '3,7',
        deleteTime: null,
      },
    ]);
    // auth.findMany 返回带 menuId 的权限记录
    prisma.auth.findMany.mockResolvedValue([
      { id: 3, permission: 'system:user:add', menuId: 4 },
      { id: 7, permission: 'system:user:delete', menuId: 4 },
    ]);
    prisma.menu.findMany.mockResolvedValue([{ id: 4, name: 'userManage' }]);

    const result = await service.getRoleInfo('9');

    expect(result.data.authButtonList).toEqual({
      userManage: ['system:user:add', 'system:user:delete'],
    });
    expect(result.data.authButton).toEqual([
      'system:user:add',
      'system:user:delete',
    ]);
  });
});
