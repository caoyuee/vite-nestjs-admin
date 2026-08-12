import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { UserService } from './user.service';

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
  post: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
});

describe('UserService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: UserService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new UserService(prisma as unknown as PrismaService);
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
    prisma.department.findFirst.mockResolvedValueOnce({ id: 1, name: '研发部' });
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

    const result = await service.getUserList({ pageNum: 1, pageSize: 10 });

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

    const result = await service.getUserList({ pageNum: 1, pageSize: 10 });

    expect(result.data.list).toEqual([
      expect.objectContaining({ id: 2, postId: 3, postName: '工程师' }),
    ]);
  });

  it('saves postId when creating a user', async () => {
    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.department.findFirst.mockResolvedValueOnce({ id: 1, name: '研发部' });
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
});
