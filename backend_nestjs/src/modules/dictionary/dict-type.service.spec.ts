import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { DictTypeService } from './dict-type.service';

const createPrisma = () => ({
  dictType: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  dictData: {
    findFirst: jest.fn(),
  },
});

describe('DictTypeService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: DictTypeService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new DictTypeService(
      prisma as unknown as PrismaService,
      {
        getDataScopeCache: jest.fn().mockResolvedValue(null),
        setDataScopeCache: jest.fn().mockResolvedValue(undefined),
        invalidateAllCaches: jest.fn().mockResolvedValue(undefined),
      } as never,
    );
  });

  it('returns paginated types filtered by name', async () => {
    prisma.dictType.findMany.mockResolvedValue([
      { id: 1, name: '用户性别', dictType: 'sys_user_sex' },
    ]);
    prisma.dictType.count.mockResolvedValue(1);

    const result = await service.getDictTypeList({
      pageNum: 1,
      pageSize: 10,
      name: '用户',
    });

    expect(result.data.total).toBe(1);
    expect(prisma.dictType.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          name: { contains: '用户' },
        }),
      }),
    );
  });

  it('throws NotFoundException when type does not exist', async () => {
    prisma.dictType.findFirst.mockResolvedValue(null);

    await expect(service.getDictTypeDetail(99)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects creating a type with duplicate dictType', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce({
      id: 2,
      dictType: 'sys_user_sex',
    });

    await expect(
      service.createDictType({ name: '用户性别', dictType: 'sys_user_sex' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.dictType.create).not.toHaveBeenCalled();
  });

  it('rejects recreating a soft-deleted dictType', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce({
      id: 9,
      dictType: 'sys_user_sex',
      deleteTime: new Date(),
    });

    await expect(
      service.createDictType({ name: '用户性别', dictType: 'sys_user_sex' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a type when dictType is unique', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce(null);
    prisma.dictType.create.mockResolvedValue({ id: 1 });

    await service.createDictType({
      name: '用户性别',
      dictType: 'sys_user_sex',
    });

    expect(prisma.dictType.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ dictType: 'sys_user_sex', status: 1 }),
      }),
    );
  });

  it('rejects editing the dictType code', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '用户性别',
      dictType: 'sys_user_sex',
    });

    await expect(
      service.updateDictType(1, { dictType: 'new_code' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.dictType.updateMany).not.toHaveBeenCalled();
  });

  it('rejects deleting a type that still has data', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '用户性别',
      dictType: 'sys_user_sex',
    });
    prisma.dictData.findFirst.mockResolvedValueOnce({
      id: 1,
      dictType: 'sys_user_sex',
    });

    await expect(service.deleteDictType(1)).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.dictType.updateMany).not.toHaveBeenCalled();
  });

  it('soft-deletes a type with no data', async () => {
    prisma.dictType.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '用户性别',
      dictType: 'sys_user_sex',
    });
    prisma.dictData.findFirst.mockResolvedValueOnce(null);
    prisma.dictType.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteDictType(1);

    expect(result.code).toBe(200);
    expect(prisma.dictType.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });
});
