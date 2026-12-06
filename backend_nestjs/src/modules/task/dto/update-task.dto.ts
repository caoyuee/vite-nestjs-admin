import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsObject, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { CREATE_TASK_ACTIONS } from './create-task.dto';

/** 编辑定时任务 DTO(taskKey 不可修改) */
export class UpdateTaskDto {
  /** 任务名称 */
  @ApiPropertyOptional({ description: '任务名称' })
  @IsOptional()
  @IsString()
  taskName?: string;

  /** cron 表达式 */
  @ApiPropertyOptional({ description: 'cron 表达式' })
  @IsOptional()
  @IsString()
  cron?: string;

  /** 动作类型 */
  @ApiPropertyOptional({ description: '动作类型', enum: CREATE_TASK_ACTIONS })
  @IsOptional()
  @IsString()
  actionType?: string;

  /** 动作参数 */
  @ApiPropertyOptional({ description: '动作参数' })
  @IsOptional()
  @IsObject()
  @Type(() => Object)
  config?: Record<string, unknown>;

  /** 描述 */
  @ApiPropertyOptional({ description: '描述' })
  @IsOptional()
  @IsString()
  description?: string;
}
