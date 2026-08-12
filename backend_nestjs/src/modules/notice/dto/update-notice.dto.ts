/**
 * @file update-notice.dto.ts
 * @description 编辑通知公告 DTO
 */
import { PartialType } from '@nestjs/swagger';
import { CreateNoticeDto } from './create-notice.dto';

/**
 * 编辑通知公告参数
 */
export class UpdateNoticeDto extends PartialType(CreateNoticeDto) {}
