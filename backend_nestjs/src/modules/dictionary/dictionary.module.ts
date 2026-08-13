/**
 * @file dictionary.module.ts
 * @description 字典模块 - 字典类型与字典数据两级管理
 *
 * 【Prisma 访问说明】
 * PrismaModule 为全局模块，无需在此重复导入，依赖通过 PrismaService 注入。
 */

import { Module } from '@nestjs/common';
import { DictTypeController } from './dict-type.controller';
import { DictDataController } from './dict-data.controller';
import { DictTypeService } from './dict-type.service';
import { DictDataService } from './dict-data.service';

@Module({
  controllers: [DictTypeController, DictDataController],
  providers: [DictTypeService, DictDataService],
  exports: [DictTypeService, DictDataService],
})
export class DictionaryModule {}
