import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { DictDataService } from './dict-data.service';

const createPrisma = () => ({
  dictData: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
});

describe('DictDataService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: DictDataService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new DictDataService(
      prisma as unknown as PrismaService,
      {
        getDataScopeCache: jest.fn().mockResolvedValue(null),
        setDataScopeCache: jest.fn().mockResolvedValue(undefined),
        invalidateAllCaches: jest.fn().mockResolvedValue(undefined),
      } as never,
    );
  });

  it('returns paginated data filtered by dictType and status', async () => {
    prisma.dictData.findMany.mockResolvedValue([
      { id: 1, dictType: 'sys_user_sex', label: '男', value: '1' },
    ]);
    prisma.dictData.count.mockResolvedValue(1);

    const result = await service.getDictDataList({
      dictType: 'sys_user_sex',
      pageNum: 1,
      pageSize: 10,
      status: 1,
    });

    expect(result.data.total).toBe(1);
    expect(prisma.dictData.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          dictType: 'sys_user_sex',
          deleteTime: null,
          status: 1,
        }),
      }),
    );
  });

  it('throws NotFoundException when data does not exist', async () => {
    prisma.dictData.findFirst.mockResolvedValue(null);

    await expect(service.getDictDataDetail(99)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('creates a dict data item', async () => {
    prisma.dictData.create.mockResolvedValue({ id: 1 });

    await service.createDictData({
      dictType: 'sys_user_sex',
      label: '男',
      value: '1',
    });

    expect(prisma.dictData.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          dictType: 'sys_user_sex',
          label: '男',
          value: '1',
          tag: 'info',
          status: 1,
        }),
      }),
    );
  });

  it('updates a dict data item with partial fields', async () => {
    prisma.dictData.findFirst.mockResolvedValueOnce({
      id: 1,
      dictType: 'sys_user_sex',
      label: '男',
      value: '1',
      tag: 'info',
      sort: 1,
      status: 1,
    });
    prisma.dictData.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.updateDictData(1, { label: '男士', sort: 5 });

    expect(result.code).toBe(200);
    expect(prisma.dictData.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ label: '男士', sort: 5 }),
      }),
    );
  });

  it('throws NotFoundException when updating a missing item', async () => {
    prisma.dictData.findFirst.mockResolvedValueOnce(null);

    await expect(service.updateDictData(99, { label: 'x' })).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.dictData.updateMany).not.toHaveBeenCalled();
  });

  it('throws BadRequestException when update affects zero rows', async () => {
    prisma.dictData.findFirst.mockResolvedValueOnce({ id: 1, label: '男' });
    prisma.dictData.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.updateDictData(1, { label: '男士' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('soft-deletes a dict data item', async () => {
    prisma.dictData.findFirst.mockResolvedValueOnce({ id: 1, label: '男' });
    prisma.dictData.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteDictData(1);

    expect(result.code).toBe(200);
    expect(prisma.dictData.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });

  it('reads only enabled data ordered by sort', async () => {
    prisma.dictData.findMany.mockResolvedValue([
      { id: 2, label: '女', value: '2', sort: 2 },
      { id: 1, label: '男', value: '1', sort: 1 },
    ]);

    const result = await service.getDictDataByType('sys_user_sex');

    expect(result.data).toHaveLength(2);
    expect(prisma.dictData.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { dictType: 'sys_user_sex', status: 1, deleteTime: null },
        orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
      }),
    );
  });

  it('throws BadRequestException when deleting a missing item', async () => {
    prisma.dictData.findFirst.mockResolvedValue(null);

    await expect(service.deleteDictData(99)).rejects.toThrow(
      BadRequestException,
    );
  });
});
