import { BadRequestException } from '@nestjs/common';
import { UploadFileService } from './upload-file.service';
import { ChunkUploadService } from './chunk-upload.service';

describe('ChunkUploadService', () => {
  let service: ChunkUploadService;
  let uploadFileService: { registerFile: jest.Mock; findByMd5: jest.Mock };

  beforeEach(() => {
    uploadFileService = {
      registerFile: jest.fn().mockResolvedValue({ code: 201 }),
      findByMd5: jest.fn().mockResolvedValue(null),
    };
    service = new ChunkUploadService(
      uploadFileService as unknown as UploadFileService,
    );
  });

  it('rejects invalid md5 format', async () => {
    await expect(
      service.saveChunk('not-hex', 0, 3, { size: 100 } as Express.Multer.File),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects saveChunk when totalChunks is invalid', async () => {
    await expect(
      service.saveChunk('a'.repeat(32), 0, 0, {
        size: 100,
      } as Express.Multer.File),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects saveChunk when chunk file is missing', async () => {
    await expect(
      service.saveChunk(
        'a'.repeat(32),
        0,
        3,
        undefined as unknown as Express.Multer.File,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns empty uploaded chunks when temp dir missing', async () => {
    const chunks = await service.getUploadedChunks('a'.repeat(32), 5);
    expect(chunks).toEqual([]);
  });

  it('returns exists=true with fileUrl when md5 already registered', async () => {
    uploadFileService.findByMd5.mockResolvedValue({
      id: 1,
      path: 'resource/upload/images/a.png',
    });

    const result = await service.checkExists('a'.repeat(32));
    expect(result).toEqual({
      exists: true,
      fileUrl: 'resource/upload/images/a.png',
    });
  });

  it('returns exists=false when md5 not registered', async () => {
    const result = await service.checkExists('b'.repeat(32));
    expect(result).toEqual({ exists: false });
  });

  it('rejects mergeChunks when not all chunks present', async () => {
    await expect(
      service.mergeChunks({
        md5: 'b'.repeat(32),
        originalName: 'a.png',
        totalChunks: 3,
        mimeType: 'image/png',
        user: { sub: '1', username: 'admin' },
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
