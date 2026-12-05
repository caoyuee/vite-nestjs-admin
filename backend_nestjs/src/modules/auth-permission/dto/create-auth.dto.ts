import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** 创建按钮权限 DTO */
export class CreateAuthDto {
  /** 权限名称(如 用户新增) */
  @ApiProperty({ description: '权限名称' })
  @IsString()
  name!: string;

  /** 权限标识(如 system:user:add) */
  @ApiProperty({ description: '权限标识,建议格式 模块:实体:动作' })
  @IsString()
  permission!: string;

  /** 所属菜单 ID */
  @ApiProperty({ description: '所属菜单 ID' })
  @Type(() => Number)
  @IsInt()
  menuId!: number;

  /** 权限类型(默认 button) */
  @ApiPropertyOptional({ description: '权限类型', default: 'button' })
  @IsOptional()
  @IsString()
  type?: string;

  /** 描述 */
  @ApiPropertyOptional({ description: '描述' })
  @IsOptional()
  @IsString()
  description?: string;

  /** 排序 */
  @ApiPropertyOptional({ description: '排序', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number;
}
