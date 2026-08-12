/**
 * 更新当前登录用户资料的 DTO
 *
 * 【与 UpdateUserDto 的区别】
 * - UpdateUserDto: 管理员在用户管理页编辑他人资料，可改部门/角色/状态
 * - UpdateProfileDto: 用户个人中心编辑自己资料，只允许改姓名/邮箱/电话/头像
 *
 * 【安全约束】
 * 个人资料编辑不允许修改 username（登录账号）、roles、status、departmentId，
 * 这些字段只能由管理员在用户管理页维护。
 */

import { IsString, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 更新当前用户资料 DTO 类
 *
 * 所有字段可选，只更新传入的字段。
 */
export class UpdateProfileDto {
  /**
   * 姓名（可选）
   */
  @ApiPropertyOptional({ description: '姓名' })
  @IsOptional()
  @IsString()
  name?: string;

  /**
   * 邮箱（可选）
   */
  @ApiPropertyOptional({ description: '邮箱' })
  @IsOptional()
  @IsString()
  email?: string;

  /**
   * 电话（可选）
   */
  @ApiPropertyOptional({ description: '电话' })
  @IsOptional()
  @IsString()
  phone?: string;

  /**
   * 头像 URL（可选）
   *
   * 由上传接口返回的相对路径，如 resource/upload/images/xxx.png
   */
  @ApiPropertyOptional({ description: '头像' })
  @IsOptional()
  @IsString()
  avatar?: string;
}
