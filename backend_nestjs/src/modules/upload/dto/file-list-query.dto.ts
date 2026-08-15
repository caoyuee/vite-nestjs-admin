/**
 * @file file-list-query.dto.ts
 * @description 文件列表查询 DTO
 */
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 文件列表查询参数
 */
export class FileListQueryDto {
  @ApiPropertyOptional({ description: '页码', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNum?: number = 1;

  @ApiPropertyOptional({ description: '每页数量', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number = 10;

  @ApiPropertyOptional({ description: '文件分类：image/document/video/other' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ description: '文件名' })
  @IsOptional()
  @IsString()
  originalName?: string;

  @ApiPropertyOptional({ description: '上传人' })
  @IsOptional()
  @IsString()
  uploaderName?: string;

  @ApiPropertyOptional({ description: '开始日期 (yyyy-MM-dd)' })
  @IsOptional()
  @IsString()
  startTime?: string;

  @ApiPropertyOptional({ description: '结束日期 (yyyy-MM-dd)' })
  @IsOptional()
  @IsString()
  endTime?: string;
}
