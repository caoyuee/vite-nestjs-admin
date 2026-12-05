import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/** 更新按钮权限 DTO(全部可选,只更新传入字段) */
export class UpdateAuthDto {
  /** 权限名称 */
  @ApiPropertyOptional({ description: '权限名称' })
  @IsOptional()
  @IsString()
  name?: string;

  /** 权限标识 */
  @ApiPropertyOptional({ description: '权限标识' })
  @IsOptional()
  @IsString()
  permission?: string;

  /** 所属菜单 ID */
  @ApiPropertyOptional({ description: '所属菜单 ID' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  menuId?: number;

  /** 权限类型 */
  @ApiPropertyOptional({ description: '权限类型' })
  @IsOptional()
  @IsString()
  type?: string;

  /** 描述 */
  @ApiPropertyOptional({ description: '描述' })
  @IsOptional()
  @IsString()
  description?: string;

  /** 排序 */
  @ApiPropertyOptional({ description: '排序' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number;
}
