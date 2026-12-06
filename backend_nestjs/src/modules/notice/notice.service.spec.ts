import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { DataScopeService } from '../../common/services/data-scope.service';
import { NoticeService } from './notice.service';

const createPrisma = () => ({
  notice: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  noticeRead: {
    upsert: jest.fn(),
    count: jest.fn(),
  },
  user: {
    findFirst: jest.fn(),
  },
});

/** 数据权限服务 mock(默认豁免,不做过滤) */
const createDataScope = () => ({
  resolveScope: jest.fn().mockResolvedValue({ kind: 'all' }),
  buildUserWhere: jest.fn().mockReturnValue({}),
  buildOwnerWhere: jest.fn().mockResolvedValue({}),
  buildLoginLogWhere: jest.fn().mockResolvedValue({}),
});

const createExcel = () => ({
  exportToBuffer: jest.fn().mockResolvedValue(Buffer.from('xlsx-bytes')),
  readWorksheetRows: jest.fn().mockResolvedValue([]),
});

describe('NoticeService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let dataScope: ReturnType<typeof createDataScope>;
  let excel: ReturnType<typeof createExcel>;
  let service: NoticeService;

  const currentUser = { sub: '1', username: 'admin' };

  beforeEach(() => {
    prisma = createPrisma();
    dataScope = createDataScope();
    excel = createExcel();
    service = new NoticeService(
      prisma as unknown as PrismaService,
      dataScope as unknown as DataScopeService,
      excel,
    );
  });

  it('导出公告列表遵循数据权限', async () => {
    dataScope.resolveScope.mockResolvedValue({
      kind: 'filter',
      deptIds: [1],
      selfOnly: false,
      userId: 9,
    });
    dataScope.buildOwnerWhere.mockResolvedValue({
      publisherId: { in: [3, 4] },
    });
    prisma.notice.findMany.mockResolvedValue([]);

    const result = await service.exportNoticeList(
      { pageNum: 1, pageSize: 10 },
      '9',
    );

    expect(prisma.notice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ publisherId: { in: [3, 4] } }),
      }),
    );
    expect(result.buffer).toBeInstanceOf(Buffer);
  });

  it('管理端公告列表按数据范围过滤 publisherId', async () => {
    dataScope.resolveScope.mockResolvedValue({
      kind: 'filter',
      deptIds: [1],
      selfOnly: false,
      userId: 9,
    });
    dataScope.buildOwnerWhere.mockResolvedValue({
      publisherId: { in: [3, 4] },
    });
    prisma.notice.findMany.mockResolvedValue([]);
    prisma.notice.count.mockResolvedValue(0);

    await service.getNoticeList({ pageNum: 1, pageSize: 10 }, '9');

    expect(dataScope.buildOwnerWhere).toHaveBeenCalledWith(
      { kind: 'filter', deptIds: [1], selfOnly: false, userId: 9 },
      'publisherId',
    );
    expect(prisma.notice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          publisherId: { in: [3, 4] },
        }),
      }),
    );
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

    await expect(service.updateStatus(1, 2, currentUser)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('writes publisher info when publishing via updateStatus', async () => {
    prisma.notice.findFirst.mockResolvedValueOnce({
      id: 1,
      title: '公告',
      status: 0,
    });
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
  describe('公告已读', () => {
    it('markAsRead:公告存在时幂等标记已读', async () => {
      prisma.notice.findFirst.mockResolvedValue({ id: 5 });
      prisma.noticeRead.upsert.mockResolvedValue({ id: 1 });

      const result = await service.markAsRead(9, 5);

      expect(result.code).toBe(200);
      expect(prisma.noticeRead.upsert).toHaveBeenCalledWith({
        where: { userId_noticeId: { userId: 9, noticeId: 5 } },
        update: {},
        create: { userId: 9, noticeId: 5 },
      });
    });

    it('markAsRead:公告不存在时抛 404', async () => {
      prisma.notice.findFirst.mockResolvedValue(null);
      await expect(service.markAsRead(9, 999)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.noticeRead.upsert).not.toHaveBeenCalled();
    });

    it('getUnreadCount:已发布数减已读数,不为负', async () => {
      prisma.notice.count.mockResolvedValue(3);
      prisma.noticeRead.count.mockResolvedValue(2);
      const result = await service.getUnreadCount(9);
      expect(result.data).toEqual({ unreadCount: 1 });
    });

    it('getUnreadCount:已读多于发布时返回 0', async () => {
      prisma.notice.count.mockResolvedValue(2);
      prisma.noticeRead.count.mockResolvedValue(5);
      const result = await service.getUnreadCount(9);
      expect(result.data).toEqual({ unreadCount: 0 });
    });
  });
});
