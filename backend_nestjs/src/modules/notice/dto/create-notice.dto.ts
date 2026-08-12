/**
 * @file create-notice.dto.ts
 * @description 创建通知公告 DTO
 */
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 创建通知公告参数
 */
export class CreateNoticeDto {
  @ApiProperty({ description: '公告标题' })
  @IsString()
  @IsNotEmpty({ message: '标题不能为空' })
  @MaxLength(200)
  title: string;

  @ApiProperty({ description: '公告内容（富文本 HTML）' })
  @IsString()
  @IsNotEmpty({ message: '内容不能为空' })
  content: string;

  @ApiPropertyOptional({
    description: '类型：notice=公告 info=通知',
    default: 'notice',
  })
  @IsOptional()
  @IsString()
  @IsIn(['notice', 'info'])
  type?: string = 'notice';

  @ApiPropertyOptional({ description: '是否置顶', default: false })
  @IsOptional()
  @IsBoolean()
  isTop?: boolean = false;

  @ApiPropertyOptional({
    description: '状态：0=草稿 1=已发布 2=已下线',
    default: 0,
  })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1, 2])
  status?: number = 0;
}
