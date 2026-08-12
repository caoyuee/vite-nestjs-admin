/**
 * @file create-post.dto.ts
 * @description 创建岗位 DTO
 */
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 创建岗位参数
 */
export class CreatePostDto {
  @ApiProperty({ description: '岗位名称' })
  @IsString()
  @IsNotEmpty({ message: '岗位名称不能为空' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ description: '岗位编码' })
  @IsString()
  @IsNotEmpty({ message: '岗位编码不能为空' })
  @MaxLength(100)
  code: string;

  @ApiPropertyOptional({ description: '排序值', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number = 0;

  @ApiPropertyOptional({ description: '状态', default: true })
  @IsOptional()
  @IsBoolean()
  status?: boolean = true;

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark?: string;
}
