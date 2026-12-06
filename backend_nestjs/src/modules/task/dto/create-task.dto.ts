import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Min } from 'class-validator';

/** 支持的任务动作类型(第一期仅清理类) */
export const CREATE_TASK_ACTIONS = [
  'clean_operation_log',
  'clean_login_log',
  'clean_temp_file',
  'clean_task_log',
] as const;

/** 创建定时任务 DTO */
export class CreateTaskDto {
  /** 任务标识(唯一) */
  @ApiProperty({ description: '任务标识(唯一)' })
  @IsString()
  @IsNotEmpty({ message: '任务标识不能为空' })
  taskKey!: string;

  /** 任务名称 */
  @ApiProperty({ description: '任务名称' })
  @IsString()
  @IsNotEmpty({ message: '任务名称不能为空' })
  taskName!: string;

  /** cron 表达式 */
  @ApiProperty({ description: 'cron 表达式,如 0 02 * * *' })
  @IsString()
  @IsNotEmpty({ message: 'cron 表达式不能为空' })
  cron!: string;

  /** 动作类型 */
  @ApiProperty({ description: '动作类型', enum: CREATE_TASK_ACTIONS })
  @IsIn(CREATE_TASK_ACTIONS as unknown as string[], {
    message: '不支持的任务动作类型',
  })
  actionType!: string;

  /** 动作参数(如 retainDays/keepCount) */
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
