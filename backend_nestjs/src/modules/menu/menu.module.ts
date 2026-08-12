/**
 * 菜单模块定义
 *
 * 【模块的作用】
 * 在 NestJS 中，模块（Module）是组织代码的基本单位
 * 每个功能模块都包含：
 * - controllers: 控制器，处理 HTTP 请求
 * - providers: 服务提供者，处理业务逻辑
 * - imports: 导入其他模块或数据库实体
 * - exports: 导出服务，供其他模块使用
 *
 * 【类比前端】
 * - 模块 ≈ Vue 的组件目录
 * - imports ≈ Vue 组件的 import 语句
 * - providers ≈ Vue 组件内部使用的 composables
 * - exports ≈ Vue 组件对外暴露的 props/methods
 *
 * 【Prisma 访问说明】
 * PrismaModule 为全局模块，无需在此重复导入，依赖通过 PrismaService 注入。
 */

import { Module } from '@nestjs/common';
import { SystemMenuController } from './menu.controller';
import { MenuService } from './menu.service';

/**
 * 菜单模块类
 *
 * @Module 装饰器告诉 NestJS 这是一个模块
 *
 * 【模块内容说明】
 * - imports: 空，数据库访问统一走全局 PrismaModule
 *
 * - controllers: 注册 MenuController 与 SystemMenuController，处理菜单相关的 HTTP 请求
 *
 * - providers: 注册 MenuService，提供菜单相关的业务逻辑
 *
 * - exports: 导出 MenuService，允许其他模块使用这个服务
 *   例如：如果其他模块需要获取菜单数据，可以导入 MenuModule
 */
@Module({
  // 数据库访问统一走全局 PrismaModule
  imports: [],

  // 注册控制器，处理 HTTP 请求
  controllers: [SystemMenuController],

  // 注册服务，提供业务逻辑
  providers: [MenuService],

  // 导出服务，允许其他模块使用
  exports: [MenuService],
})
export class MenuModule {}
