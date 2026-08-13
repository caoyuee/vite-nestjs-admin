/**
 * @file update-dict-data.dto.ts
 * @description 编辑字典数据 DTO
 *
 * 注意：不能直接使用 PartialType(CreateDictDataDto)，因为其 tag/sort/status 带默认值，
 * PartialType 会继承默认值导致部分更新时未传字段被重置。手动声明为纯可选字段。
 */
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 编辑字典数据
 */
export class UpdateDictDataDto {
  @ApiPropertyOptional({ description: '所属字典类型编码' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  dictType?: string;

  @ApiPropertyOptional({ description: '显示文本' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  label?: string;

  @ApiPropertyOptional({ description: '实际值' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  value?: string;

  @ApiPropertyOptional({ description: '标签类型' })
  @IsOptional()
  @IsString()
  @IsIn(['success', 'info', 'warning', 'danger'])
  tag?: string;

  @ApiPropertyOptional({ description: '排序值' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number;

  @ApiPropertyOptional({ description: '状态：0=禁用 1=启用' })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  status?: number;
}
