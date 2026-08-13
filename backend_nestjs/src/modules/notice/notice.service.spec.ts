import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { NoticeService } from './notice.service';

const createPrisma = () => ({
  notice: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  user: {
    findFirst: jest.fn(),
  },
});

describe('NoticeService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: NoticeService;

  const currentUser = { sub: '1', username: 'admin' };

  beforeEach(() => {
    prisma = createPrisma();
    service = new NoticeService(prisma as unknown as PrismaService);
  });

  it('returns only published notices with top first', async () => {
    prisma.notice.findMany.mockResolvedValue([
      { id: 2, title: '置顶公告', isTop: true, status: 1 },
      { id: 1, title: '普通公告', isTop: false, status: 1 },
    ]);
    prisma.notice.count.mockResolvedValue(2);

    const result = await service.getPublicNotices({ pageNum: 1, pageSize: 10 });

    expect(result.data.total).toBe(2);
    expect(prisma.notice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 1, deleteTime: null }),
        orderBy: [{ isTop: 'desc' }, { publishTime: 'desc' }],
      }),
    );
  });

  it('throws NotFoundException for unpublished public detail', async () => {
    prisma.notice.findFirst.mockResolvedValueOnce(null);

    await expect(service.getPublicNoticeDetail(99)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.notice.updateMany).not.toHaveBeenCalled();
  });

  it('increments viewCount when fetching published public detail', async () => {
    prisma.notice.findFirst.mockResolvedValueOnce({
      id: 1,
      title: '公告',
      status: 1,
    });
    prisma.notice.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.getPublicNoticeDetail(1);

    expect(result.code).toBe(200);
    expect(prisma.notice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, status: 1, deleteTime: null },
        data: expect.objectContaining({ viewCount: { increment: 1 } }),
      }),
    );
  });

  it('writes publisher info when publishing a notice', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 1, name: '张三' });
    prisma.notice.create.mockResolvedValue({ id: 1 });

    await service.createNotice(
      { title: '新公告', content: '<p>内容</p>', status: 1 },
      currentUser,
    );

    expect(prisma.notice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          publisherId: 1,
          publisherName: '张三',
          publishTime: expect.any(Date),
        }),
      }),
    );
  });

  it('rejects invalid status change', async () => {
    prisma.notice.findFirst.mockResolvedValue(null);

    await expect(
      service.updateStatus(1, 2, currentUser),
    ).rejects.toThrow(NotFoundException);
  });

  it('writes publisher info when publishing via updateStatus', async () => {
    prisma.notice.findFirst.mockResolvedValueOnce({ id: 1, title: '公告', status: 0 });
    prisma.user.findFirst.mockResolvedValueOnce({ id: 1, name: '张三' });
    prisma.notice.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.updateStatus(1, 1, currentUser);

    expect(result.code).toBe(200);
    expect(prisma.notice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({
          status: 1,
          publisherId: 1,
          publisherName: '张三',
          publishTime: expect.any(Date),
        }),
      }),
    );
  });

  it('soft-deletes a notice', async () => {
    prisma.notice.findFirst.mockResolvedValueOnce({ id: 1, title: '公告' });
    prisma.notice.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteNotice(1);

    expect(result.code).toBe(200);
    expect(prisma.notice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });
});
