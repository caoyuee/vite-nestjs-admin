/**
 * @file dictionary.module.ts
 * @description 字典模块 - 负责字典管理的所有功能
 *
 * 模块职责说明：
 * - 字典 CRUD（增删改查）
 * - 按类型获取字典选项
 *
 * 【Prisma 访问说明】
 * PrismaModule 为全局模块，无需在此重复导入，依赖通过 PrismaService 注入。
 */

import { Module } from '@nestjs/common';
import { SystemDictionaryController } from './dictionary.controller';
import { DictionaryService } from './dictionary.service';

/**
 * 字典模块
 *
 * @class DictionaryModule
 *
 * @description
 * 字典管理模块，包含：
 * - DictionaryController: 处理字典相关的 HTTP 请求
 * - DictionaryService: 字典业务逻辑
 */
@Module({
  imports: [],
  controllers: [SystemDictionaryController],
  providers: [DictionaryService],
  exports: [DictionaryService],
})
export class DictionaryModule {}
