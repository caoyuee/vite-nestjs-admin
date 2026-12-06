import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { DataScopeService } from '../../common/services/data-scope.service';
import { ExcelService } from '../../common/services/excel.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import { UserService } from './user.service';

type DelegateMock = Record<string, jest.Mock>;

const createPrisma = () => ({
  $transaction: jest
    .fn()
    .mockImplementation((ops: unknown[]) => Promise.all(ops)),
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
  post: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
  role: {
    findMany: jest.fn(),
  },
});

/** 数据权限服务 mock(默认豁免,不做过滤) */
const createDataScope = () => ({
  resolveScope: jest.fn().mockResolvedValue({ kind: 'all' }),
  buildUserWhere: jest.fn().mockReturnValue({}),
  buildOwnerWhere: jest.fn().mockResolvedValue({}),
  buildLoginLogWhere: jest.fn().mockResolvedValue({}),
});

/** Excel 服务 mock */
const createExcel = () => ({
  exportToBuffer: jest.fn().mockResolvedValue(Buffer.from('xlsx-bytes')),
  readWorksheetRows: jest.fn().mockResolvedValue([]),
});

/** 会话存储 mock */
const createTokenStore = () => ({
  saveSession: jest.fn().mockResolvedValue(undefined),
  removeSession: jest.fn().mockResolvedValue(undefined),
  invalidateUserCache: jest.fn().mockResolvedValue(undefined),
  isTokenValid: jest.fn().mockResolvedValue(true),
  renewSessionTtlIfNeeded: jest.fn().mockResolvedValue(undefined),
});

describe('UserService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let dataScope: ReturnType<typeof createDataScope>;
  let excel: ReturnType<typeof createExcel>;
  let service: UserService;

  beforeEach(() => {
    prisma = createPrisma();
    dataScope = createDataScope();
    excel = createExcel();
    tokenStore = createTokenStore();
    service = new UserService(
      prisma as unknown as PrismaService,
      dataScope as unknown as DataScopeService,
      excel as unknown as ExcelService,
      tokenStore as unknown as TokenStoreService,
    );
  });

  it('rejects creating a user when the department does not exist', async () => {
    // 创建用户先查用户名（user.findFirst），再查部门（department.findFirst），均不存在
    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.department.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.createUser({
        name: '张三',
        username: 'zhangsan',
        password: '123456',
        departmentId: 99,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('saves departmentId when creating a user', async () => {
    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.department.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '研发部',
    });
    prisma.user.create.mockResolvedValue({ id: 1 });

    await service.createUser({
      name: '李四',
      username: 'lisi',
      password: '123456',
      departmentId: 1,
    });

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: '李四',
          username: 'lisi',
          departmentId: 1,
        }),
      }),
    );
  });

  it('returns departmentName in the user list', async () => {
    prisma.user.findMany.mockResolvedValue([
      {
        id: 1,
        username: 'lisi',
        password: 'hashed',
        name: '李四',
        departmentId: 1,
        roles: '',
      },
    ]);
    prisma.user.count.mockResolvedValue(1);
    prisma.department.findMany.mockResolvedValue([{ id: 1, name: '研发部' }]);

    const result = await service.getUserList({ pageNum: 1, pageSize: 10 }, '1');

    expect(result.data.list).toEqual([
      expect.objectContaining({
        id: 1,
        username: 'lisi',
        name: '李四',
        departmentId: 1,
        departmentName: '研发部',
        roles: [],
      }),
    ]);
    expect(result.data.list[0]).not.toHaveProperty('password');
  });

  it('returns postName in the user list', async () => {
    prisma.user.findMany.mockResolvedValue([
      {
        id: 2,
        username: 'wangwu',
        password: 'hashed',
        name: '王五',
        departmentId: 1,
        postId: 3,
        roles: '',
      },
    ]);
    prisma.user.count.mockResolvedValue(1);
    prisma.department.findMany.mockResolvedValue([{ id: 1, name: '研发部' }]);
    prisma.post.findMany.mockResolvedValue([{ id: 3, name: '工程师' }]);

    const result = await service.getUserList({ pageNum: 1, pageSize: 10 }, '1');

    expect(result.data.list).toEqual([
      expect.objectContaining({ id: 2, postId: 3, postName: '工程师' }),
    ]);
  });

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

  it('导入用户名表内重复时报错且不入库', async () => {
    excel.readWorksheetRows.mockResolvedValue([
      {
        rowNumber: 2,
        values: {
          '用户名*': 'tom',
          '姓名*': '汤姆',
          '部门ID*': 1,
          初始密码: '123456',
        },
      },
      {
        rowNumber: 3,
        values: {
          '用户名*': 'tom',
          '姓名*': '重复',
          '部门ID*': 1,
          初始密码: '123456',
        },
      },
    ]);
    prisma.user.findMany.mockResolvedValue([{ username: 'existing' }]);
    prisma.department.findMany.mockResolvedValue([{ id: 1 }]);

    await expect(
      service.importUsers({ buffer: Buffer.from('x') }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.importUsers({ buffer: Buffer.from('x') }),
    ).rejects.toThrow(/第3行/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('导入部门不存在时报错明细', async () => {
    excel.readWorksheetRows.mockResolvedValue([
      {
        rowNumber: 2,
        values: { '用户名*': 'tom', '姓名*': '汤姆', '部门ID*': 999 },
      },
    ]);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.department.findMany.mockResolvedValue([]);

    await expect(
      service.importUsers({ buffer: Buffer.from('x') }),
    ).rejects.toThrow(/部门不存在/);
  });

  it('导入成功走事务入库,密码缺省用默认值', async () => {
    excel.readWorksheetRows.mockResolvedValue([
      {
        rowNumber: 2,
        values: { '用户名*': 'tom', '姓名*': '汤姆', '部门ID*': 1 },
      },
    ]);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.department.findMany.mockResolvedValue([{ id: 1 }]);
    prisma.role.findMany.mockResolvedValue([]);
    prisma.user.create.mockResolvedValue({ id: 1 });

    const result = await service.importUsers({
      buffer: Buffer.from('x'),
    });

    expect(result.data.success).toBe(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const created = prisma.user.create.mock.calls[0][0];
    expect(created.data.username).toBe('tom');
    expect(created.data.password).not.toBe('123456');
  });

  it('导出复用数据权限过滤', async () => {
    dataScope.resolveScope.mockResolvedValue({
      kind: 'filter',
      deptIds: [1],
      selfOnly: true,
      userId: 9,
    });
    dataScope.buildUserWhere.mockReturnValue({
      OR: [{ departmentId: { in: [1] } }],
    });
    prisma.user.findMany.mockResolvedValue([]);
    prisma.department.findMany.mockResolvedValue([]);
    prisma.post.findMany.mockResolvedValue([]);
    prisma.role.findMany.mockResolvedValue([]);

    const result = await service.exportUsers({ pageNum: 1, pageSize: 10 }, '9');

    expect(dataScope.resolveScope).toHaveBeenCalledWith('9');
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ OR: [{ departmentId: { in: [1] } }] }),
      }),
    );
    expect(result.buffer).toBeInstanceOf(Buffer);
    expect(result.filename).toContain('用户列表');
  });

  it('saves postId when creating a user', async () => {
    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.department.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '研发部',
    });
    prisma.post.findFirst.mockResolvedValueOnce({ id: 3, name: '工程师' });
    prisma.user.create.mockResolvedValue({ id: 1 });

    await service.createUser({
      name: '王五',
      username: 'wangwu',
      password: '123456',
      departmentId: 1,
      postId: 3,
    });

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          departmentId: 1,
          postId: 3,
        }),
      }),
    );
  });

  it('禁用用户时立即踢出其在线会话', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 5, status: true });
    prisma.user.updateMany.mockResolvedValue({ count: 1 });

    await service.updateUser({ id: '5', status: false });

    expect(tokenStore.removeSession).toHaveBeenCalledWith('5');
  });

  it('删除用户时立即踢出其在线会话', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 5 });
    prisma.user.updateMany.mockResolvedValue({ count: 1 });

    await service.deleteUser('5');

    expect(tokenStore.removeSession).toHaveBeenCalledWith('5');
  });

  it('修改密码成功后立即踢出当前会话', async () => {
    const bcrypt = require('bcryptjs');
    prisma.user.findFirst.mockResolvedValue({
      id: 5,
      password: bcrypt.hashSync('old123456', 10),
    });
    prisma.user.updateMany.mockResolvedValue({ count: 1 });

    await service.resetPassword('5', { oldPassword: 'old123456', newPassword: 'new123456' });

    expect(tokenStore.removeSession).toHaveBeenCalledWith('5');
  });
});
