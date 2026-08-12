/**
 * @file user.module.ts
 * @description 用户模块 - 负责用户管理的所有功能
 *
 * 模块职责说明：
 * - 用户 CRUD（增删改查）
 * - 用户信息查询
 * - 密码重置
 *
 * 类比前端：
 * - 类似于 Vue 的用户管理模块
 * - 类似于一个独立的功能模块
 */

import { Module } from '@nestjs/common';
import { SystemUsersController } from './user.controller';
import { UserService } from './user.service';

/**
 * 用户模块
 *
 * @class UserModule
 *
 * @description
 * 用户管理模块，包含：
 * - UserController: 处理用户相关的 HTTP 请求
 * - UserService: 用户业务逻辑
 *
 * 数据库访问通过全局 PrismaModule 提供的 PrismaService 完成，无需 forFeature。
 */
@Module({
  // PrismaModule 为全局模块，无需在此 imports
  imports: [],

  // 注册控制器
  controllers: [SystemUsersController],

  // 注册服务
  providers: [UserService],

  // 导出服务，供其他模块使用
  exports: [UserService],
})
export class UserModule {}
