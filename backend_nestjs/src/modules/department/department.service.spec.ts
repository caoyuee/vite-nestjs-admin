import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { DepartmentService } from './department.service';

const createPrisma = () => ({
  department: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
});

describe('DepartmentService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: DepartmentService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new DepartmentService(prisma as unknown as PrismaService);
  });

  it('returns departments as a tree ordered by sort', async () => {
    prisma.department.findMany.mockResolvedValue([
      { id: 2, parentId: 1, name: '研发一组', sort: 2 },
      { id: 1, parentId: 0, name: '研发部', sort: 1 },
      { id: 3, parentId: 1, name: '研发二组', sort: 1 },
    ]);
    prisma.department.count.mockResolvedValue(3);

    const result = await service.getDepartmentList({
      pageNum: 1,
      pageSize: 10,
    });

    expect(result.data.list).toEqual([
      {
        id: 1,
        parentId: 0,
        name: '研发部',
        sort: 1,
        children: [
          { id: 3, parentId: 1, name: '研发二组', sort: 1 },
          { id: 2, parentId: 1, name: '研发一组', sort: 2 },
        ],
      },
    ]);
    expect(result.data.total).toBe(3);
  });

  it('rejects deleting a department that still has children', async () => {
    prisma.department.findFirst
      .mockResolvedValueOnce({ id: 1, name: '研发部' })
      .mockResolvedValueOnce({ id: 2, parentId: 1, name: '研发一组' });

    await expect(service.deleteDepartment(1)).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.department.updateMany).not.toHaveBeenCalled();
  });
});
