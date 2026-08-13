/**
 * @file dict-data-list-query.dto.ts
 * @description 字典数据列表查询 DTO
 */
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 字典数据列表查询参数
 */
export class DictDataListQueryDto {
  @ApiProperty({ description: '所属字典类型编码' })
  @IsString()
  @IsNotEmpty({ message: '所属字典类型不能为空' })
  dictType: string;

  @ApiPropertyOptional({ description: '页码', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNum?: number = 1;

  @ApiPropertyOptional({ description: '每页数量', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number = 10;

  @ApiPropertyOptional({ description: '显示文本' })
  @IsOptional()
  @IsString()
  label?: string;

  @ApiPropertyOptional({ description: '实际值' })
  @IsOptional()
  @IsString()
  value?: string;

  @ApiPropertyOptional({ description: '状态' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  status?: number;
}
