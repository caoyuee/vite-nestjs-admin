/**
 * @file chunk-upload.controller.ts
 * @description 切片上传控制器
 */

import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { Public } from '../../common/decorators/public.decorator';
import type { JwtPayload } from '../../common/interfaces/response.interface';
import { ChunkUploadService } from './chunk-upload.service';
import { SaveChunkDto } from './dto/save-chunk.dto';
import { MergeChunkDto } from './dto/merge-chunk.dto';
import { ChunkStatusQueryDto } from './dto/chunk-status-query.dto';

/**
 * 切片上传控制器
 */
@ApiTags('切片上传')
@Controller('api/upload')
@ApiBearerAuth()
export class ChunkUploadController {
  constructor(private readonly chunkUploadService: ChunkUploadService) {}

  @Public()
  @Post('chunk')
  @ApiOperation({ summary: '上传单个分片' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('chunk', { limits: { fileSize: 3 * 1024 * 1024 } }),
  )
  uploadChunk(
    @Query() query: SaveChunkDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.chunkUploadService.saveChunk(
      query.md5,
      query.chunkIndex,
      query.totalChunks,
      file,
    );
  }

  @Public()
  @Get('chunk/status')
  @ApiOperation({ summary: '查询已传分片（断点续传）' })
  async getChunkStatus(@Query() query: ChunkStatusQueryDto) {
    const uploaded = await this.chunkUploadService.getUploadedChunks(
      query.md5,
      query.totalChunks,
    );
    return {
      code: 200,
      message: 'success',
      data: { uploadedChunks: uploaded },
    };
  }

  @Public()
  @Get('chunk/check')
  @ApiOperation({ summary: '秒传检查' })
  async checkChunk(@Query('md5') md5: string) {
    const result = await this.chunkUploadService.checkExists(md5);
    return {
      code: 200,
      message: 'success',
      data: result,
    };
  }

  @UseGuards(JwtAuthGuard)
  @OperationLog('文件管理')
  @Post('chunk/merge')
  @ApiOperation({ summary: '合并分片并登记' })
  mergeChunk(
    @Body() mergeChunkDto: MergeChunkDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.chunkUploadService.mergeChunks({
      ...mergeChunkDto,
      user,
    });
  }
}
