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

  it('rejects saveChunk when totalChunks is invalid', async () => {
    await expect(
      service.saveChunk('abc', 0, 0, { size: 100 } as Express.Multer.File),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects saveChunk when chunk file is missing', async () => {
    await expect(
      service.saveChunk('abc', 0, 3, undefined as unknown as Express.Multer.File),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns empty uploaded chunks when temp dir missing', async () => {
    const chunks = await service.getUploadedChunks('missing_md5_xyz', 5);
    expect(chunks).toEqual([]);
  });

  it('returns exists=true with fileUrl when md5 already registered', async () => {
    uploadFileService.findByMd5.mockResolvedValue({
      id: 1,
      path: 'resource/upload/images/a.png',
    });

    const result = await service.checkExists('abc');
    expect(result).toEqual({
      exists: true,
      fileUrl: 'resource/upload/images/a.png',
    });
  });

  it('returns exists=false when md5 not registered', async () => {
    const result = await service.checkExists('new_md5_xyz');
    expect(result).toEqual({ exists: false });
  });

  it('rejects mergeChunks when not all chunks present', async () => {
    await expect(
      service.mergeChunks({
        md5: 'missing_chunks_md5',
        originalName: 'a.png',
        totalChunks: 3,
        mimeType: 'image/png',
        user: { sub: '1', username: 'admin' },
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
