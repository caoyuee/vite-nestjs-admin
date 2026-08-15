/**
 * @file save-chunk.dto.ts
 * @description 保存分片 DTO（query 参数）
 */
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * 保存分片参数（query）
 */
export class SaveChunkDto {
  @ApiProperty({ description: '文件 md5' })
  @IsString()
  @IsNotEmpty()
  md5: string;

  @ApiProperty({ description: '分片序号（0 起）' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  chunkIndex: number;

  @ApiProperty({ description: '总分片数' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  totalChunks: number;
}
