/**
 * @file file.controller.ts
 * @description 文件管理控制器
 */

import {
  Body,
  Res,
  Controller,
  Delete,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SkipResponse } from '../../common/decorators/skip-response.decorator';
import type { Response } from 'express';
import type { JwtPayload } from '../../common/interfaces/response.interface';
import { UploadFileService } from './upload-file.service';
import { FileListQueryDto } from './dto/file-list-query.dto';

/**
 * 文件管理控制器
 */
@ApiTags('文件管理')
@Controller('api/system/files')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class FileController {
  constructor(private readonly uploadFileService: UploadFileService) {}

  @Get()
  @ApiOperation({ summary: '获取文件列表' })
  getFileList(
    @Query() query: FileListQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.uploadFileService.getFileList(query, user.sub);
  }

  @Post('export')
  @OperationLog('文件管理')
  @ApiOperation({ summary: '导出文件记录' })
  @SkipResponse()
  async exportFiles(
    @Body() query: FileListQueryDto,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.uploadFileService.exportFileList(
      query,
      user.sub,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="files.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.end(buffer);
  }

  @Delete(':id')
  @OperationLog('文件管理')
  @ApiOperation({ summary: '删除文件' })
  deleteFile(@Param('id') id: string) {
    return this.uploadFileService.deleteFile(Number(id));
  }
}
