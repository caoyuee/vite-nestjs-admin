/**
 * @file update-config.dto.ts
 * @description 编辑系统参数 DTO
 *
 * 注意：不能直接使用 PartialType(CreateConfigDto)，因为 CreateConfigDto 的
 * configType/isBuiltin/status 带默认值，PartialType 会继承默认值导致部分更新时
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
 * 编辑系统参数
 */
export class UpdateConfigDto {
  @ApiPropertyOptional({ description: '配置名称' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ description: '配置键（唯一，内置项不允许修改）' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  configKey?: string;

  @ApiPropertyOptional({ description: '配置值' })
  @IsOptional()
  @IsString()
  configValue?: string;

  @ApiPropertyOptional({
    description: '类型：string=字符串 number=数字 boolean=布尔 json=JSON',
  })
  @IsOptional()
  @IsString()
  @IsIn(['string', 'number', 'boolean', 'json'])
  configType?: string;

  @ApiPropertyOptional({ description: '是否内置（不允许修改）' })
  @IsOptional()
  @IsBoolean()
  isBuiltin?: boolean;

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
