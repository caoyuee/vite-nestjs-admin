/**
 * 角色模块定义
 *
 * 【业务说明】
 * 角色是权限管理的核心概念：
 * - 用户可以拥有一个或多个角色
 * - 角色关联菜单权限、按钮权限、表格权限
 * - 通过角色实现灵活的权限控制
 *
 * 【类比前端】
 * 类似于前端权限系统中的角色配置：
 * - admin 角色可以访问所有功能
 * - editor 角色只能编辑内容
 * - viewer 角色只能查看
 *
 * 【Prisma 访问说明】
 * PrismaModule 为全局模块，无需在此重复导入，依赖通过 PrismaService 注入。
 */
import { Module } from '@nestjs/common';
import { SystemRoleController } from './role.controller';
import { RoleService } from './role.service';

/**
 * 角色模块类
 *
 * 【模块内容说明】
 * - imports: 空，数据库访问统一走全局 PrismaModule
 * - controllers: 角色控制器（兼容旧路由 + 语义化资源路由）
 * - providers: RoleService
 * - exports: RoleService
 */
@Module({
  imports: [],
  controllers: [SystemRoleController],
  providers: [RoleService],
  exports: [RoleService],
})
export class RoleModule {}
