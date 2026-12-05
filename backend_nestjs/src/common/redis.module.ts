/**
 * @file redis.module.ts
 * @description 全局 Redis 模块 - 统一提供 REDIS_CLIENT 供任意模块注入
 */
import { Global, Module } from '@nestjs/common';
import { REDIS_CLIENT, createRedisClient } from '../config/redis.config';

@Global()
@Module({
  providers: [{ provide: REDIS_CLIENT, useFactory: createRedisClient }],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
