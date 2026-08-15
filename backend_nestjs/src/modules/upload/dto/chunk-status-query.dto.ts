/**
 * @file chunk-status-query.dto.ts
 * @description 查询已传分片 DTO（query 参数）
 */
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * 查询已传分片参数
 */
export class ChunkStatusQueryDto {
  @ApiProperty({ description: '文件 md5' })
  @IsString()
  @IsNotEmpty()
  md5: string;

  @ApiProperty({ description: '总分片数' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(256)
  totalChunks: number;
}
