import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/** 在线用户列表查询参数 */
export class OnlineUserQueryDto {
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

  /** 用户名（模糊匹配） */
  @ApiPropertyOptional({ description: '用户名(模糊匹配)' })
  @IsOptional()
  @IsString()
  username?: string;
}
