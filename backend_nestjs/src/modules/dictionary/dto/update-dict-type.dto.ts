/**
 * @file update-dict-type.dto.ts
 * @description 编辑字典类型 DTO
 *
 * 注意：不能直接使用 PartialType(CreateDictTypeDto)，因为其 status 带默认值，
 * PartialType 会继承默认值导致部分更新时未传字段被重置。手动声明为纯可选字段。
 */
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 编辑字典类型
 */
export class UpdateDictTypeDto {
  @ApiPropertyOptional({ description: '类型名称' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ description: '类型编码' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  dictType?: string;

  @ApiPropertyOptional({ description: '状态：0=禁用 1=启用' })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  status?: number;

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark?: string;
}
