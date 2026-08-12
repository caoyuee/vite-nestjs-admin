/**
 * @file prisma.module.ts
 * @description 全局 Prisma 模块 - 提供 PrismaService 供任意模块注入
 */
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './services/prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
