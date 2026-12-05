/**
 * @file excel.module.ts
 * @description 全局 Excel 模块 - 提供 ExcelService 供业务模块注入
 */
import { Global, Module } from '@nestjs/common';
import { ExcelService } from './services/excel.service';

@Global()
@Module({
  providers: [ExcelService],
  exports: [ExcelService],
})
export class ExcelModule {}
