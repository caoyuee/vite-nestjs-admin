/**
 * @file toggle-task.dto.ts
 * @description 切换定时任务状态 DTO
 */
import { IsIn, IsInt } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * 切换定时任务状态参数
 */
export class ToggleTaskDto {
  @ApiProperty({ description: '状态：0=停用 1=启用' })
  @IsInt()
  @IsIn([0, 1])
  status: number;
}
