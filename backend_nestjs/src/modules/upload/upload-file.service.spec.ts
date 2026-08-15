import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { UploadFileService } from './upload-file.service';

const createPrisma = () => ({
  uploadFile: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
});

describe('UploadFileService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: UploadFileService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new UploadFileService(prisma as unknown as PrismaService);
  });

  it('returns paginated files filtered by category and name', async () => {
    prisma.uploadFile.findMany.mockResolvedValue([
      { id: 1, originalName: 'a.png', category: 'image' },
    ]);
    prisma.uploadFile.count.mockResolvedValue(1);

    const result = await service.getFileList({
      pageNum: 1,
      pageSize: 10,
      category: 'image',
      originalName: 'a',
    });

    expect(result.data.total).toBe(1);
    expect(prisma.uploadFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          category: 'image',
          originalName: { contains: 'a' },
        }),
      }),
    );
  });

  it('throws NotFoundException when deleting a missing file', async () => {
    prisma.uploadFile.findFirst.mockResolvedValue(null);

    await expect(service.deleteFile(99)).rejects.toThrow(NotFoundException);
  });

  it('soft-deletes metadata and removes physical file', async () => {
    prisma.uploadFile.findFirst.mockResolvedValueOnce({
      id: 1,
      path: 'resource/upload/images/does_not_exist_xyz.png',
    });
    prisma.uploadFile.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteFile(1);

    expect(result.code).toBe(200);
    expect(prisma.uploadFile.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });

  it('registers a file record', async () => {
    prisma.uploadFile.create.mockResolvedValue({ id: 1 });

    const result = await service.registerFile({
      md5: 'abc',
      originalName: 'a.png',
      filename: 'a.png',
      path: 'resource/upload/images/a.png',
      mimeType: 'image/png',
      size: 100,
      category: 'image',
      uploaderId: 1,
      uploaderName: 'admin',
    });

    expect(result.code).toBe(201);
    expect(prisma.uploadFile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ md5: 'abc', category: 'image' }),
      }),
    );
  });

  it('finds a file by md5', async () => {
    prisma.uploadFile.findFirst.mockResolvedValueOnce({
      id: 1,
      path: 'resource/upload/images/a.png',
    });

    const file = await service.findByMd5('abc');
    expect(file?.path).toBe('resource/upload/images/a.png');
    expect(prisma.uploadFile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { md5: 'abc', deleteTime: null } }),
    );
  });
});
