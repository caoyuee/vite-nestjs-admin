/**
 * @file task-log-query.dto.ts
 * @description 定时任务执行日志查询 DTO
 */
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 定时任务执行日志查询参数
 */
export class TaskLogQueryDto {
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

  @ApiPropertyOptional({ description: '任务键' })
  @IsOptional()
  @IsString()
  taskKey?: string;

  @ApiPropertyOptional({ description: '执行结果：0=失败 1=成功' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  status?: number;
}
