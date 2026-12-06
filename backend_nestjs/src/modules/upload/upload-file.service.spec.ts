import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { DataScopeService } from '../../common/services/data-scope.service';
import { ExcelService } from '../../common/services/excel.service';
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

describe('UploadFileService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let dataScope: ReturnType<typeof createDataScope>;
  let excel: ReturnType<typeof createExcel>;
  let service: UploadFileService;

  beforeEach(() => {
    prisma = createPrisma();
    dataScope = createDataScope();
    excel = createExcel();
    service = new UploadFileService(
      prisma as unknown as PrismaService,
      dataScope as unknown as DataScopeService,
      excel,
    );
  });

  it('returns paginated files filtered by category and name', async () => {
    prisma.uploadFile.findMany.mockResolvedValue([
      { id: 1, originalName: 'a.png', category: 'image' },
    ]);
    prisma.uploadFile.count.mockResolvedValue(1);

    const result = await service.getFileList(
      {
        pageNum: 1,
        pageSize: 10,
        category: 'image',
        originalName: 'a',
      },
      '1',
    );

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

  it('文件列表按数据范围过滤 uploaderId', async () => {
    dataScope.resolveScope.mockResolvedValue({
      kind: 'filter',
      deptIds: [1],
      selfOnly: true,
      userId: 9,
    });
    dataScope.buildOwnerWhere.mockResolvedValue({ uploaderId: { in: [9] } });
    prisma.uploadFile.findMany.mockResolvedValue([]);
    prisma.uploadFile.count.mockResolvedValue(0);

    await service.getFileList({ pageNum: 1, pageSize: 10 }, '9');

    expect(dataScope.buildOwnerWhere).toHaveBeenCalledWith(
      { kind: 'filter', deptIds: [1], selfOnly: true, userId: 9 },
      'uploaderId',
    );
    expect(prisma.uploadFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          uploaderId: { in: [9] },
        }),
      }),
    );
  });

  it('导出文件记录遵循数据权限', async () => {
    dataScope.resolveScope.mockResolvedValue({
      kind: 'filter',
      deptIds: [1],
      selfOnly: true,
      userId: 9,
    });
    dataScope.buildOwnerWhere.mockResolvedValue({ uploaderId: { in: [9] } });
    prisma.uploadFile.findMany.mockResolvedValue([]);

    const result = await service.exportFileList(
      { pageNum: 1, pageSize: 10 },
      '9',
    );

    expect(prisma.uploadFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ uploaderId: { in: [9] } }),
      }),
    );
    expect(result.buffer).toBeInstanceOf(Buffer);
  });
});
