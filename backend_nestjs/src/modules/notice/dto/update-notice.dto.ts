/**
 * @file update-notice.dto.ts
 * @description 编辑通知公告 DTO
 *
 * 注意：不能直接使用 PartialType(CreateNoticeDto)，因为 CreateNoticeDto 的
 * type/isTop/status 带默认值，PartialType 会继承默认值导致部分更新时
 * 未传字段被重置。此处手动声明为纯可选字段（无默认值）。
 */
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 编辑通知公告参数
 */
export class UpdateNoticeDto {
  @ApiPropertyOptional({ description: '公告标题' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ description: '公告内容（富文本 HTML）' })
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional({ description: '类型：notice=公告 info=通知' })
  @IsOptional()
  @IsString()
  @IsIn(['notice', 'info'])
  type?: string;

  @ApiPropertyOptional({ description: '是否置顶' })
  @IsOptional()
  @IsBoolean()
  isTop?: boolean;

  @ApiPropertyOptional({ description: '状态：0=草稿 1=已发布 2=已下线' })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1, 2])
  status?: number;
}
