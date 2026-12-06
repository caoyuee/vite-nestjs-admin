/**
 * 更新角色的数据传输对象
 *
 * @description
 * 用于角色编辑接口，所有业务字段均为可选字段，Controller 通过路径参数确定要编辑的角色 ID。
 */

import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Min,
  Max,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

// CSV 字符串与数组双兼容:旧列表数据(字符串)和表单提交(数组)都能通过校验
const csvToArray = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value.split(',').map((item) => item.trim()).filter((item) => item !== '')
    : value;


import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 角色更新 DTO
 *
 * @class UpdateRoleDto
 * @description 编辑角色时只提交需要修改的字段。
 */
export class UpdateRoleDto {
  /**
   * 排序序号
   */
  @ApiPropertyOptional({ description: '排序序号' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number;

  /**
   * 角色标识符
   */
  @ApiPropertyOptional({ description: '角色标识符' })
  @IsOptional()
  @IsString()
  role?: string;

  /**
   * 角色名称
   */
  @ApiPropertyOptional({ description: '角色名称' })
  @IsOptional()
  @IsString()
  name?: string;

  /**
   * 角色描述
   */
  @ApiPropertyOptional({ description: '角色描述' })
  @IsOptional()
  @IsString()
  description?: string;

  /**
   * 角色状态
   */
  @ApiPropertyOptional({ description: '角色状态' })
  @IsOptional()
  @IsBoolean()
  status?: boolean;

  /**
   * 菜单权限 ID 列表
   */
  @ApiPropertyOptional({ description: '菜单权限ID列表', type: [String] })
  @IsOptional()
  @Transform(csvToArray)
  @IsArray()
  useMenus?: (string | number)[];

  /**
   * 按钮权限 ID 列表
   */
  @ApiPropertyOptional({ description: '按钮权限ID列表', type: [String] })
  @IsOptional()
  @Transform(csvToArray)
  @IsArray()
  authButton?: string[];

  /**
   * 表格权限 ID 列表
   */
  @ApiPropertyOptional({ description: '表格权限ID列表', type: [String] })
  @IsOptional()
  @Transform(csvToArray)
  @IsArray()
  useProTable?: string[];

  /**
   * 数据范围
   *
   * 1=全部数据 2=自定义部门 3=本部门 4=本部门及以下 5=仅本人
   * 与若依对齐,默认 1(全部),存量行为不变
   */
  @ApiPropertyOptional({
    description: '数据范围:1全部 2自定义部门 3本部门 4本部门及以下 5仅本人',
    enum: [1, 2, 3, 4, 5],
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  dataScope?: number;

  /**
   * 自定义部门 ID 列表(dataScope=2 时必填)
   */
  @ApiPropertyOptional({ description: '自定义部门ID列表(dataScope=2时必填)', type: [Number] })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  customDept?: number[];
}
