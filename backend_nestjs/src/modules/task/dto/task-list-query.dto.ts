/**
 * @file task-list-query.dto.ts
 * @description 定时任务列表查询 DTO
 */
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 定时任务列表查询参数
 */
export class TaskListQueryDto {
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

  @ApiPropertyOptional({ description: '任务名称' })
  @IsOptional()
  @IsString()
  taskName?: string;

  @ApiPropertyOptional({ description: '任务键' })
  @IsOptional()
  @IsString()
  taskKey?: string;

  @ApiPropertyOptional({ description: '状态：0=停用 1=启用' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  status?: number;
}
