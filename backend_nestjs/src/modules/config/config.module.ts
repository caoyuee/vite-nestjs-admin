/**
 * @file config.module.ts
 * @description 系统参数模块定义
 */
import { Module } from '@nestjs/common';
import { ConfigController } from './config.controller';
import { SystemConfigService } from './config.service';

@Module({
  controllers: [ConfigController],
  providers: [SystemConfigService],
  exports: [SystemConfigService],
})
export class ConfigModule {}
