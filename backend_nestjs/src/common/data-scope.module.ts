/**
 * @file data-scope.module.ts
 * @description 全局数据权限模块 - 提供 DataScopeService 供业务模块注入
 */
import { Global, Module } from '@nestjs/common';
import { DataScopeService } from './services/data-scope.service';

@Global()
@Module({
  providers: [DataScopeService],
  exports: [DataScopeService],
})
export class DataScopeModule {}
