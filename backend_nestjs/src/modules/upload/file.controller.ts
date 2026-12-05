/**
 * @file file.controller.ts
 * @description 文件管理控制器
 */

import {
  Controller,
  Delete,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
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
  getFileList(@Query() query: FileListQueryDto, @CurrentUser() user: JwtPayload) {
    return this.uploadFileService.getFileList(query, user.sub);
  }

  @Delete(':id')
  @OperationLog('文件管理')
  @ApiOperation({ summary: '删除文件' })
  deleteFile(@Param('id') id: string) {
    return this.uploadFileService.deleteFile(Number(id));
  }
}
