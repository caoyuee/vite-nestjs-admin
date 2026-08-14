/**
 * @file prisma.service.ts
 * @description Prisma 数据库服务 - 封装 PrismaClient 与 PostgreSQL 驱动适配器
 *
 * 运行机制：
 * - 使用 @prisma/adapter-pg 驱动适配器连接 PostgreSQL（Prisma 7 不再依赖 Rust 引擎）
 * - 连接参数从环境变量读取，与 ConfigModule 加载的 DB_* 保持一致
 * - onModuleInit 连接、onModuleDestroy 断开
 */
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import type { PoolConfig } from 'pg';
import { PrismaClient } from '../../generated/prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const poolConfig: PoolConfig = {
      host: process.env.DB_HOST || '127.0.0.1',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'asdzxc123.',
      database: process.env.DB_NAME || 'nestjs_vite',
      max: 10,
    };
    super({
      adapter: new PrismaPg(poolConfig),
    });
  }

  /** 应用启动时建立数据库连接 */
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /** 应用关闭时断开数据库连接 */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
