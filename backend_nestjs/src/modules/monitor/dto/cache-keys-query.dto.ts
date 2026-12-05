import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/** 缓存 key 列表查询参数(prefix 白名单校验在 Service 层) */
export class CacheKeysQueryDto {
  /** 缓存前缀(须在白名单内) */
  @ApiPropertyOptional({ description: '缓存前缀(白名单内)', required: true })
  @IsString()
  prefix!: string;

  /** 页码 */
  @ApiPropertyOptional({ description: '页码', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNum?: number;

  /** 每页数量 */
  @ApiPropertyOptional({ description: '每页数量', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}
