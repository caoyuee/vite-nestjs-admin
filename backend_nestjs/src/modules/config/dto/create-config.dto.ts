/**
 * @file create-config.dto.ts
 * @description 创建系统参数 DTO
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
 * 创建系统参数
 */
export class CreateConfigDto {
  @ApiProperty({ description: '配置名称' })
  @IsString()
  @IsNotEmpty({ message: '配置名称不能为空' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ description: '配置键（唯一，供代码读取）' })
  @IsString()
  @IsNotEmpty({ message: '配置键不能为空' })
  @MaxLength(100)
  configKey: string;

  @ApiProperty({ description: '配置值（按 configType 存储文本）' })
  @IsString()
  @IsNotEmpty({ message: '配置值不能为空' })
  configValue: string;

  @ApiPropertyOptional({
    description: '类型：string=字符串 number=数字 boolean=布尔 json=JSON',
    default: 'string',
  })
  @IsOptional()
  @IsString()
  @IsIn(['string', 'number', 'boolean', 'json'])
  configType?: string = 'string';

  @ApiPropertyOptional({ description: '是否内置', default: false })
  @IsOptional()
  @IsBoolean()
  isBuiltin?: boolean = false;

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
