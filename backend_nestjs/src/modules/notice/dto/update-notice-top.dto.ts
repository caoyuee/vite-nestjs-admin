/**
 * @file update-notice-top.dto.ts
 * @description 切换公告置顶 DTO
 */
import { IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * 切换公告置顶参数
 */
export class UpdateNoticeTopDto {
  @ApiProperty({ description: '是否置顶' })
  @IsBoolean()
  isTop: boolean;
}
