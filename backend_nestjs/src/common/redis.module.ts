/**
 * @file redis.module.ts
 * @description 全局 Redis 模块 - 统一提供 REDIS_CLIENT 与 TokenStoreService 供任意模块注入
 */
import { Global, Module } from '@nestjs/common';
import { REDIS_CLIENT, createRedisClient } from '../config/redis.config';
import { TokenStoreService } from './services/token-store.service';

@Global()
@Module({
  providers: [
    { provide: REDIS_CLIENT, useFactory: createRedisClient },
    TokenStoreService,
  ],
  exports: [REDIS_CLIENT, TokenStoreService],
})
export class RedisModule {}
