/**
 * @file create-dict-type.dto.ts
 * @description 创建字典类型 DTO
 */
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 创建字典类型
 */
export class CreateDictTypeDto {
  @ApiProperty({ description: '类型名称' })
  @IsString()
  @IsNotEmpty({ message: '类型名称不能为空' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ description: '类型编码（唯一，如 sys_user_sex）' })
  @IsString()
  @IsNotEmpty({ message: '类型编码不能为空' })
  @MaxLength(100)
  dictType: string;

  @ApiPropertyOptional({ description: '状态：0=禁用 1=启用', default: 1 })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  status?: number = 1;

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark?: string;
}
