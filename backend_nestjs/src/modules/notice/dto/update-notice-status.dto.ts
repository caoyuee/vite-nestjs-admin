/**
 * @file update-notice-status.dto.ts
 * @description 切换公告状态 DTO
 */
import { IsIn, IsInt } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * 切换公告状态参数
 */
export class UpdateNoticeStatusDto {
  @ApiProperty({ description: '状态：0=草稿 1=已发布 2=已下线' })
  @IsInt()
  @IsIn([0, 1, 2])
  status: number;
}
