/**
 * @file token-store.service.ts
 * @description 登录会话存储服务 - token 与在线会话信息的统一读写层
 *
 * Key 设计(单端登录,每用户一个会话):
 * - token_{userId}       String  JWT token,用于主动失效比对
 * - token_info_{userId}  Hash    会话信息(username/name/ip/browser/os/loginTime)
 * 两个 key TTL 同步(7 天),登录时覆盖写入,登出/强退时一并删除。
 */

import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../../config/redis.config';

/** 会话 TTL(秒):与 JWT 有效期一致 */
export const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

/** 滑动续期阈值(秒):剩余低于该值时续满,即"3 天无操作开始濒临过期" */
export const TOKEN_RENEW_THRESHOLD_SECONDS = 3 * 24 * 60 * 60;

/** 登录会话信息(存于 Redis Hash) */
export interface SessionInfo {
  username: string;
  name: string;
  ip: string;
  browser: string;
  os: string;
  loginTime: string;
}

/** 在线会话列表项 */
export interface OnlineSession {
  userId: number;
  username: string;
  name: string;
  ip: string;
  browser: string;
  os: string;
  loginTime: string;
  /** 剩余有效秒数 */
  ttl: number;
}

@Injectable()
export class TokenStoreService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private tokenKey(userId: number | string): string {
    return `token_${userId}`;
  }

  private infoKey(userId: number | string): string {
    return `token_info_${userId}`;
  }

  /**
   * 登录成功后保存 token 与会话信息(覆盖旧会话,单端登录语义)
   */
  async saveSession(
    userId: number | string,
    token: string,
    info: SessionInfo,
  ): Promise<void> {
    const multi = this.redis.multi();
    multi.set(this.tokenKey(userId), token, 'EX', TOKEN_TTL_SECONDS);
    // hset 不会清空旧字段,先删再写保证结构干净
    multi.del(this.infoKey(userId));
    multi.hset(this.infoKey(userId), { ...info });
    multi.expire(this.infoKey(userId), TOKEN_TTL_SECONDS);
    await multi.exec();
  }

  /**
   * 删除会话(登出/强退共用)
   */
  async removeSession(userId: number | string): Promise<void> {
    await this.redis.del(this.tokenKey(userId), this.infoKey(userId));
  }

  /**
   * 校验请求 token 是否为当前有效会话 token
   */
  async isTokenValid(userId: string, token: string): Promise<boolean> {
    const stored = await this.redis.get(this.tokenKey(userId));
    return stored === token;
  }

  /**
   * 滑动续期:剩余 TTL 低于阈值时把会话两个 key 续回满
   *
   * 供认证守卫在每次请求成功比对后调用;阈值取 7 天的一半,
   * 避免每个请求都写 Redis。JWT 过期权威已移交 Redis(签名仍校验)。
   */
  async renewSessionTtlIfNeeded(userId: number | string): Promise<void> {
    const ttl = await this.redis.ttl(this.tokenKey(userId));
    // ttl <= 0:key 不存在(-2)或无过期(-1),均不续期
    if (ttl <= 0 || ttl >= TOKEN_RENEW_THRESHOLD_SECONDS) return;
    const multi = this.redis.multi();
    multi.expire(this.tokenKey(userId), TOKEN_TTL_SECONDS);
    multi.expire(this.infoKey(userId), TOKEN_TTL_SECONDS);
    await multi.exec();
  }

  /** 登录失败计数 key */
  private failKey(username: string): string {
    return `login_fail_${username}`;
  }

  /**
   * 读取登录失败计数(无 key 返回 0)
   */
  async getFailCount(username: string): Promise<number> {
    const value = await this.redis.get(this.failKey(username));
    const count = Number(value);
    return Number.isInteger(count) && count > 0 ? count : 0;
  }

  /**
   * 读取登录锁定的剩余秒数(key 不存在返回 -2)
   */
  async getFailTtl(username: string): Promise<number> {
    return this.redis.ttl(this.failKey(username));
  }

  /**
   * 登录失败计数 +1,首次写入时设置锁定窗口
   */
  async recordFail(username: string, lockMinutes: number): Promise<void> {
    const count = await this.redis.incr(this.failKey(username));
    if (count === 1) {
      await this.redis.expire(this.failKey(username), lockMinutes * 60);
    }
  }

  /**
   * 清除登录失败计数(登录成功后调用)
   */
  async clearFail(username: string): Promise<void> {
    await this.redis.del(this.failKey(username));
  }

  /**
   * 遍历在线会话(SCAN token_info_*,避免 KEYS 阻塞)
   */
  async listSessions(): Promise<OnlineSession[]> {
    const sessions: OnlineSession[] = [];
    let cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        'token_info_*',
        'COUNT',
        100,
      );
      cursor = next;
      for (const key of keys) {
        const userId = Number(key.replace('token_info_', ''));
        if (!Number.isInteger(userId)) continue;
        const info = await this.redis.hgetall(key);
        if (!info || Object.keys(info).length === 0) continue;
        const ttl = await this.redis.ttl(key);
        sessions.push({
          userId,
          username: info.username ?? '',
          name: info.name ?? '',
          ip: info.ip ?? '',
          browser: info.browser ?? 'Unknown',
          os: info.os ?? 'Unknown',
          loginTime: info.loginTime ?? '',
          ttl,
        });
      }
    } while (cursor !== '0');
    return sessions;
  }
}
