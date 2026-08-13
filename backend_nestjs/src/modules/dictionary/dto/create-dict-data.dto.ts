/**
 * @file create-dict-data.dto.ts
 * @description 创建字典数据 DTO
 */
import {
  IsIn,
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
 * 创建字典数据
 */
export class CreateDictDataDto {
  @ApiProperty({ description: '所属字典类型编码' })
  @IsString()
  @IsNotEmpty({ message: '所属字典类型不能为空' })
  @MaxLength(100)
  dictType: string;

  @ApiProperty({ description: '显示文本' })
  @IsString()
  @IsNotEmpty({ message: '显示文本不能为空' })
  @MaxLength(100)
  label: string;

  @ApiProperty({ description: '实际值' })
  @IsString()
  @IsNotEmpty({ message: '实际值不能为空' })
  @MaxLength(100)
  value: string;

  @ApiPropertyOptional({
    description: '标签类型：success/info/warning/danger',
    default: 'info',
  })
  @IsOptional()
  @IsString()
  @IsIn(['success', 'info', 'warning', 'danger'])
  tag?: string = 'info';

  @ApiPropertyOptional({ description: '排序值', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number = 0;

  @ApiPropertyOptional({ description: '状态：0=禁用 1=启用', default: 1 })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  status?: number = 1;
}
