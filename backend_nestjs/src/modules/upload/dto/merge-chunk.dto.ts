/**
 * @file merge-chunk.dto.ts
 * @description 合并分片 DTO
 */
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 合并分片参数
 */
export class MergeChunkDto {
  @ApiProperty({ description: '文件 md5' })
  @IsString()
  @IsNotEmpty()
  md5: string;

  @ApiProperty({ description: '原始文件名' })
  @IsString()
  @IsNotEmpty()
  originalName: string;

  @ApiProperty({ description: '总分片数' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(256)
  totalChunks: number;

  @ApiPropertyOptional({ description: 'MIME 类型' })
  @IsOptional()
  @IsString()
  mimeType?: string;
}
