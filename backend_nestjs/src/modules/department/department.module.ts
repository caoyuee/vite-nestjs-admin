/**
 * @file department.module.ts
 * @description 部门模块
 *
 * 【Prisma 访问说明】
 * PrismaModule 为全局模块，无需在此重复导入，依赖通过 PrismaService 注入。
 */

import { Module } from '@nestjs/common';
import { DepartmentController } from './department.controller';
import { DepartmentService } from './department.service';

/**
 * 部门模块
 */
@Module({
  imports: [],
  controllers: [DepartmentController],
  providers: [DepartmentService],
  exports: [DepartmentService],
})
export class DepartmentModule {}
