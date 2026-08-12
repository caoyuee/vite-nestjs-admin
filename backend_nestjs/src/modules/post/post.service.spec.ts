import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { PostService } from './post.service';

const createPrisma = () => ({
  post: {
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

describe('PostService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: PostService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new PostService(prisma as unknown as PrismaService);
  });

  it('returns paginated posts filtered by name and status', async () => {
    prisma.post.findMany.mockResolvedValue([
      { id: 1, name: '工程师', code: 'engineer', sort: 1, status: true },
    ]);
    prisma.post.count.mockResolvedValue(1);

    const result = await service.getPostList({
      pageNum: 1,
      pageSize: 10,
      name: '工程',
      status: true,
    });

    expect(result.data.list).toEqual([
      expect.objectContaining({ id: 1, name: '工程师', code: 'engineer' }),
    ]);
    expect(result.data.total).toBe(1);
    expect(prisma.post.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          name: { contains: '工程' },
          status: true,
        }),
      }),
    );
  });

  it('throws NotFoundException when post does not exist', async () => {
    prisma.post.findFirst.mockResolvedValue(null);

    await expect(service.getPostDetail(99)).rejects.toThrow(NotFoundException);
  });

  it('rejects creating a post with a duplicate code', async () => {
    prisma.post.findFirst.mockResolvedValueOnce({ id: 2, code: 'engineer' });

    await expect(
      service.createPost({ name: '工程师', code: 'engineer' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.post.create).not.toHaveBeenCalled();
  });

  it('creates a post when code is unique', async () => {
    prisma.post.findFirst.mockResolvedValueOnce(null);
    prisma.post.create.mockResolvedValue({ id: 1 });

    await service.createPost({ name: '工程师', code: 'engineer', sort: 1 });

    expect(prisma.post.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: '工程师',
          code: 'engineer',
          sort: 1,
        }),
      }),
    );
  });

  it('rejects deleting a post that still has active users', async () => {
    prisma.post.findFirst.mockResolvedValueOnce({ id: 1, name: '工程师' });
    prisma.user.findFirst.mockResolvedValueOnce({ id: 1, postId: 1 });

    await expect(service.deletePost(1)).rejects.toThrow(BadRequestException);
    expect(prisma.post.updateMany).not.toHaveBeenCalled();
  });

  it('soft-deletes a post when no active users reference it', async () => {
    prisma.post.findFirst.mockResolvedValueOnce({ id: 1, name: '工程师' });
    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.post.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deletePost(1);

    expect(result.code).toBe(200);
    expect(prisma.post.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });
});
