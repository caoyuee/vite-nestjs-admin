import { NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { TokenStoreService } from './token-store.service';
import { DataScopeService } from './data-scope.service';

const createPrisma = () => ({
  role: { findMany: jest.fn() },
  user: { findFirst: jest.fn(), findMany: jest.fn() },
  department: { findMany: jest.fn() },
});

const createTokenStore = () => ({
  getDataScopeCache: jest.fn().mockResolvedValue(null),
  setDataScopeCache: jest.fn().mockResolvedValue(undefined),
});

/** 构造角色记录 */
const role = (
  id: number,
  dataScope: number,
  customDept = '',
  roleKey = `role_${id}`,
) => ({
  id,
  role: roleKey,
  status: true,
  dataScope,
  customDept,
});

describe('DataScopeService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let tokenStore: ReturnType<typeof createTokenStore>;
  let service: DataScopeService;

  beforeEach(() => {
    prisma = createPrisma();
    tokenStore = createTokenStore();
    service = new DataScopeService(
      prisma as unknown as PrismaService,
      tokenStore as unknown as TokenStoreService,
    );
  });

  describe('resolveScope', () => {
    it('用户 ID=1 时豁免,返回 all,不查角色', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 1,
        roles: '3',
        departmentId: 9,
      });
      await expect(service.resolveScope('1')).resolves.toEqual({ kind: 'all' });
      expect(prisma.role.findMany).not.toHaveBeenCalled();
    });

    it('拥有 admin 角色时豁免,返回 all', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 2,
        roles: '3',
        departmentId: 1,
      });
      prisma.role.findMany.mockResolvedValue([role(3, 5, '', 'admin')]);
      await expect(service.resolveScope('2')).resolves.toEqual({ kind: 'all' });
    });

    it('用户不存在时抛出 NotFoundException', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(service.resolveScope('999')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('无角色时仅本人', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 5,
        roles: '',
        departmentId: null,
      });
      await expect(service.resolveScope('5')).resolves.toEqual({
        kind: 'filter',
        deptIds: [],
        selfOnly: true,
        userId: 5,
      });
    });

    it('角色查询条件带 status: true 且过滤软删除', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 6,
        roles: '10',
        departmentId: 1,
      });
      prisma.role.findMany.mockResolvedValue([]);
      await service.resolveScope('6');
      expect(prisma.role.findMany).toHaveBeenCalledWith({
        where: { id: { in: [10] }, status: true, deleteTime: null },
      });
    });

    it('本部门及以下:展开全部子孙部门,不含兄弟部门', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 6,
        roles: '10',
        departmentId: 1,
      });
      prisma.role.findMany.mockResolvedValue([role(10, 4)]);
      prisma.department.findMany.mockResolvedValue([
        { id: 1, parentId: 0 },
        { id: 11, parentId: 1 },
        { id: 111, parentId: 11 },
        { id: 2, parentId: 0 },
      ]);
      const result = (await service.resolveScope('6')) as {
        deptIds: number[];
        selfOnly: boolean;
      };
      expect([...result.deptIds].sort((a, b) => a - b)).toEqual([1, 11, 111]);
      expect(result.selfOnly).toBe(false);
    });

    it('多角色取并集:自定义部门 ∪ 本部门 ∪ 本人', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 7,
        roles: '20,21,22',
        departmentId: 3,
      });
      prisma.role.findMany.mockResolvedValue([
        role(20, 2, '100,101'),
        role(21, 3),
        role(22, 5),
      ]);
      prisma.department.findMany.mockResolvedValue([
        { id: 100, parentId: 0 },
        { id: 101, parentId: 0 },
        { id: 3, parentId: 0 },
      ]);
      const result = (await service.resolveScope('7')) as {
        deptIds: number[];
        selfOnly: boolean;
      };
      expect([...result.deptIds].sort((a, b) => a - b)).toEqual([3, 100, 101]);
      expect(result.selfOnly).toBe(true);
    });

    it('任一角色为全部数据时返回 all', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 8,
        roles: '30,31',
        departmentId: 1,
      });
      prisma.role.findMany.mockResolvedValue([role(30, 5), role(31, 1)]);
      await expect(service.resolveScope('8')).resolves.toEqual({ kind: 'all' });
    });

    it('自定义部门中的不存在/已删除部门被过滤', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 9,
        roles: '40',
        departmentId: null,
      });
      prisma.role.findMany.mockResolvedValue([role(40, 2, '100,200')]);
      prisma.department.findMany.mockResolvedValue([{ id: 100, parentId: 0 }]);
      const result = (await service.resolveScope('9')) as {
        deptIds: number[];
        selfOnly: boolean;
      };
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
        service.buildUserWhere({
          kind: 'filter',
          deptIds: [1, 2],
          selfOnly: true,
          userId: 7,
        }),
      ).toEqual({ OR: [{ departmentId: { in: [1, 2] } }, { id: 7 }] });
    });

    it('filter:仅部门不含本人', () => {
      expect(
        service.buildUserWhere({
          kind: 'filter',
          deptIds: [3],
          selfOnly: false,
          userId: 7,
        }),
      ).toEqual({ OR: [{ departmentId: { in: [3] } }] });
    });

    it('filter:无部门且不含本人时查不到任何数据', () => {
      expect(
        service.buildUserWhere({
          kind: 'filter',
          deptIds: [],
          selfOnly: false,
          userId: 7,
        }),
      ).toEqual({ id: -1 });
    });
  });

  describe('buildOwnerWhere', () => {
    it('all 返回空对象', async () => {
      await expect(
        service.buildOwnerWhere({ kind: 'all' }, 'userId'),
      ).resolves.toEqual({});
    });

    it('filter:解析范围内用户后按归属字段过滤', async () => {
      prisma.user.findMany.mockResolvedValue([{ id: 3 }, { id: 4 }]);
      const where = await service.buildOwnerWhere(
        { kind: 'filter', deptIds: [1], selfOnly: true, userId: 7 },
        'uploaderId',
      );
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: {
          deleteTime: null,
          OR: [{ departmentId: { in: [1] } }, { id: 7 }],
        },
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
