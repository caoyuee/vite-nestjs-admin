/**
 * 创建角色的数据传输对象（DTO）
 *
 * 【业务说明】
 * 角色是权限管理的核心，每个角色包含：
 * - 基本信息：名称、标识符、描述
 * - 权限配置：菜单权限、按钮权限、表格权限
 *
 * 【类比前端】
 * 类似于角色管理页面的新增角色表单
 */

import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
  Max,
  IsArray,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

// CSV 字符串与数组双兼容:旧列表数据(字符串)和表单提交(数组)都能通过校验
const csvToArray = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value.split(',').map((item) => item.trim()).filter((item) => item !== '')
    : value;


import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 创建角色的 DTO 类
 */
export class CreateRoleDto {
  /**
   * 排序序号
   *
   * 用于角色列表的排序
   * 数字越小越靠前
   */
  @ApiPropertyOptional({ description: '排序序号', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number;

  /**
   * 角色标识符（必填）
   *
   * 角色的唯一标识，用于代码中判断角色
   * 例如：'admin'、'editor'、'viewer'
   *
   * 【类比前端】
   * 类似于前端代码中判断用户角色的标识：
   * if (user.role === 'admin') { ... }
   */
  @ApiProperty({ description: '角色标识符' })
  @IsString()
  @IsNotEmpty({ message: '角色标识符不能为空' })
  role: string;

  /**
   * 角色名称（必填）
   *
   * 显示给用户看的名称
   * 例如：'管理员'、'编辑员'、'访客'
   */
  @ApiProperty({ description: '角色名称' })
  @IsString()
  @IsNotEmpty({ message: '角色名称不能为空' })
  name: string;

  /**
   * 角色描述（必填）
   *
   * 描述角色的职责和权限范围
   */
  @ApiProperty({ description: '角色描述' })
  @IsString()
  @IsNotEmpty({ message: '角色描述不能为空' })
  description: string;

  /**
   * 角色状态
   *
   * true: 启用，可以分配给用户
   * false: 禁用，不能分配给用户
   */
  @ApiPropertyOptional({ description: '角色状态', default: true })
  @IsOptional()
  @IsBoolean()
  status?: boolean;

  /**
   * ProTable 表格权限
   *
   * 控制用户可以看到哪些表格列
   * 存储的是权限标识符数组
   *
   * 【类比前端】
   * 前端根据这个数组控制表格列的显示：
   * columns.filter(col => useProTable.includes(col.key))
   */
  @ApiPropertyOptional({ description: 'ProTable表格权限', type: [String] })
  @IsOptional()
  @Transform(csvToArray)
  @IsArray()
  useProTable?: string[];

  /**
   * 按钮权限
   *
   * 控制用户可以使用哪些按钮
   * 存储的是权限 ID 数组
   *
   * 【类比前端】
   * 前端根据这个数组控制按钮的显示：
   * <button v-if="hasPermission('user:delete')">删除</button>
   */
  @ApiPropertyOptional({ description: '按钮权限', type: [String] })
  @IsOptional()
  @Transform(csvToArray)
  @IsArray()
  authButton?: string[];

  /**
   * 菜单权限 ID 列表
   *
   * 控制用户可以看到哪些菜单
   * 存储的是菜单 ID 数组
   *
   * 【类比前端】
   * 前端根据这个数组过滤路由配置，生成侧边栏菜单
   */
  @ApiPropertyOptional({ description: '菜单权限ID列表', type: [String] })
  @IsOptional()
  @Transform(csvToArray)
  @IsArray()
  useMenus?: (string | number)[];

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
