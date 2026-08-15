/**
 * @file upload.module.ts
 * @description 上传模块定义
 */
import { Module } from '@nestjs/common';
import { UploadController } from './upload.controller';
import { ChunkUploadController } from './chunk-upload.controller';
import { FileController } from './file.controller';
import { UploadFileService } from './upload-file.service';
import { ChunkUploadService } from './chunk-upload.service';

@Module({
  controllers: [UploadController, ChunkUploadController, FileController],
  providers: [UploadFileService, ChunkUploadService],
  exports: [UploadFileService, ChunkUploadService],
})
export class UploadModule {}
