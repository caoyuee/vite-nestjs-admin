/**
 * 权限模块定义
 *
 * 【业务说明】
 * 权限（Auth）是系统中最细粒度的权限控制单元：
 * - 按钮权限：控制按钮的显示/隐藏
 * - 表格列权限：控制表格列的显示/隐藏
 * - 其他功能权限
 *
 * 【权限与角色的关系】
 * - 权限是最小单位
 * - 角色包含多个权限
 * - 用户拥有角色，间接拥有权限
 *
 * 【Prisma 访问说明】
 * PrismaModule 为全局模块，无需在此重复导入，依赖通过 PrismaService 注入。
 */

import { Module } from '@nestjs/common';
import { SystemPermissionController } from './auth-permission.controller';
import { AuthPermissionService } from './auth-permission.service';

/**
 * 权限模块类
 */
@Module({
  imports: [],
  controllers: [SystemPermissionController],
  providers: [AuthPermissionService],
  exports: [AuthPermissionService],
})
export class AuthPermissionModule {}
