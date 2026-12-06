import { Redis } from 'ioredis';
import { TokenStoreService } from './token-store.service';

/** 链式 multi mock(ioredis multi 返回支持链式调用并以 exec 收尾) */
const createMulti = () => {
  const multi: Record<string, jest.Mock> = {
    set: jest.fn(),
    del: jest.fn(),
    hset: jest.fn(),
    expire: jest.fn(),
    exec: jest.fn().mockResolvedValue([]),
  };
  return multi;
};

const createRedis = () => ({
  multi: jest.fn(),
  del: jest.fn(),
  get: jest.fn(),
  hgetall: jest.fn(),
  ttl: jest.fn(),
  scan: jest.fn(),
  incr: jest.fn(),
  expire: jest.fn(),
  set: jest.fn(),
});

describe('TokenStoreService', () => {
  let redis: ReturnType<typeof createRedis>;
  let service: TokenStoreService;

  beforeEach(() => {
    redis = createRedis();
    service = new TokenStoreService(redis as unknown as Redis);
  });

  it('saveSession 同步写入 token 与会话信息,TTL 一致', async () => {
    const multi = createMulti();
    redis.multi.mockReturnValue(multi);

    await service.saveSession(9, 'jwt-abc', {
      username: 'tom',
      name: '汤姆',
      ip: '127.0.0.1',
      browser: 'Chrome',
      os: 'Windows',
      loginTime: '2026-12-05T10:00:00.000Z',
    });

    expect(redis.multi).toHaveBeenCalled();
    expect(multi.set).toHaveBeenCalledWith(
      'token_9',
      'jwt-abc',
      'EX',
      7 * 24 * 60 * 60,
    );
    expect(multi.del).toHaveBeenCalledWith('token_info_9');
    expect(multi.hset).toHaveBeenCalledWith(
      'token_info_9',
      expect.objectContaining({ username: 'tom', name: '汤姆' }),
    );
    expect(multi.expire).toHaveBeenCalledWith('token_info_9', 7 * 24 * 60 * 60);
    expect(multi.exec).toHaveBeenCalled();
  });

  it('removeSession 同时删除 token 与会话信息', async () => {
    redis.del.mockResolvedValue(2);
    await service.removeSession('9');
    expect(redis.del).toHaveBeenCalledWith('token_9', 'token_info_9');
  });

  it('isTokenValid 比对存储 token', async () => {
    redis.get.mockResolvedValue('jwt-abc');
    await expect(service.isTokenValid('9', 'jwt-abc')).resolves.toBe(true);
    await expect(service.isTokenValid('9', 'jwt-other')).resolves.toBe(false);
  });

  it('listSessions 遍历 SCAN 并解析会话', async () => {
    redis.scan
      .mockResolvedValueOnce(['5', ['token_info_9', 'token_info_10']])
      .mockResolvedValueOnce(['0', []]);
    redis.hgetall
      .mockResolvedValueOnce({
        username: 'tom',
        name: '汤姆',
        ip: '127.0.0.1',
        browser: 'Chrome',
        os: 'Windows',
        loginTime: '2026-12-05T10:00:00.000Z',
      })
      .mockResolvedValueOnce({});
    redis.ttl.mockResolvedValue(3600);

    const sessions = await service.listSessions();

    expect(redis.scan).toHaveBeenCalledWith(
      '0',
      'MATCH',
      'token_info_*',
      'COUNT',
      100,
    );
    expect(sessions).toEqual([
      {
        userId: 9,
        username: 'tom',
        name: '汤姆',
        ip: '127.0.0.1',
        browser: 'Chrome',
        os: 'Windows',
        loginTime: '2026-12-05T10:00:00.000Z',
        ttl: 3600,
      },
    ]);
  });

  describe('renewSessionTtlIfNeeded', () => {
    it('剩余 TTL 低于阈值时续满两个 key', async () => {
      redis.ttl
        .mockResolvedValueOnce(100) // token_ 剩余 100 秒 < 3 天
        .mockResolvedValueOnce(50); // token_info_
      redis.expire.mockResolvedValue(1);
      const multi = {
        expire: jest.fn(),
        exec: jest.fn().mockResolvedValue([]),
      };
      redis.multi.mockReturnValue(multi);

      await service.renewSessionTtlIfNeeded('9');

      expect(multi.expire).toHaveBeenCalledWith('token_9', 7 * 24 * 60 * 60);
      expect(multi.expire).toHaveBeenCalledWith(
        'token_info_9',
        7 * 24 * 60 * 60,
      );
      expect(multi.exec).toHaveBeenCalled();
    });

    it('剩余 TTL 高于阈值时不续期', async () => {
      redis.ttl.mockResolvedValue(6 * 24 * 60 * 60); // 6 天 > 3 天

      await service.renewSessionTtlIfNeeded('9');

      expect(redis.expire).not.toHaveBeenCalled();
    });

    it('key 不存在(ttl=-2)时不续期', async () => {
      redis.ttl.mockResolvedValue(-2);

      await service.renewSessionTtlIfNeeded('9');

      expect(redis.expire).not.toHaveBeenCalled();
    });
  });

  describe('登录失败计数', () => {
    it('recordFail 首次 INCR 并设置锁定窗口', async () => {
      redis.incr.mockResolvedValue(1);

      await service.recordFail('tom', 10);

      expect(redis.incr).toHaveBeenCalledWith('login_fail_tom');
      expect(redis.expire).toHaveBeenCalledWith('login_fail_tom', 600);
    });

    it('getFailCount 返回计数', async () => {
      redis.get.mockResolvedValue('3');
      await expect(service.getFailCount('tom')).resolves.toBe(3);
    });

    it('getFailTtl 返回锁定剩余秒数', async () => {
      redis.ttl.mockResolvedValue(300);
      await expect(service.getFailTtl('tom')).resolves.toBe(300);
      expect(redis.ttl).toHaveBeenCalledWith('login_fail_tom');
    });

    it('clearFail 删除计数', async () => {
      await service.clearFail('tom');
      expect(redis.del).toHaveBeenCalledWith('login_fail_tom');
    });
  });
});
