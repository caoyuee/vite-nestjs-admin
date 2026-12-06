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
      redis.ttl.mockResolvedValueOnce(100).mockResolvedValueOnce(50);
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
      redis.ttl.mockResolvedValue(6 * 24 * 60 * 60);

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

  describe('权限与数据范围缓存', () => {
    it('getPermissionCache 命中返回缓存对象', async () => {
      redis.get.mockResolvedValue(
        JSON.stringify({
          permissions: ['system:user:edit'],
          useMenus: ['userManage'],
        }),
      );
      await expect(service.getPermissionCache('9')).resolves.toEqual({
        permissions: ['system:user:edit'],
        useMenus: ['userManage'],
      });
    });

    it('getPermissionCache 未命中返回 null', async () => {
      redis.get.mockResolvedValue(null);
      await expect(service.getPermissionCache('9')).resolves.toBeNull();
    });

    it('setPermissionCache 写入并设置 TTL', async () => {
      redis.set.mockResolvedValue('OK');
      await service.setPermissionCache('9', {
        permissions: ['system:user:edit'],
        useMenus: ['userManage'],
      });
      expect(redis.set).toHaveBeenCalledWith(
        'perm_cache_9',
        expect.stringContaining('system:user:edit'),
        'EX',
        300,
      );
    });

    it('getDataScopeCache 命中返回数据范围结果', async () => {
      redis.get.mockResolvedValue(JSON.stringify({ kind: 'all' }));
      await expect(service.getDataScopeCache('9')).resolves.toEqual({
        kind: 'all',
      });
    });

    it('setDataScopeCache 写入并设置 TTL', async () => {
      redis.set.mockResolvedValue('OK');
      await service.setDataScopeCache('9', { kind: 'all' });
      expect(redis.set).toHaveBeenCalledWith(
        'scope_cache_9',
        expect.stringContaining('all'),
        'EX',
        300,
      );
    });

    it('invalidateUserCache 删除权限与数据范围缓存', async () => {
      redis.del.mockResolvedValue(2);
      await service.invalidateUserCache('9');
      expect(redis.del).toHaveBeenCalledWith('perm_cache_9', 'scope_cache_9');
    });

    it('invalidateAllCaches 遍历删除全部权限缓存 key', async () => {
      // 4 组 pattern 各 SCAN 一次(cursor 立即回 0)
      redis.scan
        .mockResolvedValueOnce(['0', ['perm_cache_1', 'scope_cache_1']])
        .mockResolvedValueOnce(['0', []])
        .mockResolvedValueOnce(['0', ['menu_tree_1']])
        .mockResolvedValueOnce(['0', ['dict_cache_sys_yes_no']]);
      redis.del
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      await service.invalidateAllCaches();

      expect(redis.del).toHaveBeenCalledWith('perm_cache_1', 'scope_cache_1');
      expect(redis.del).toHaveBeenCalledWith('menu_tree_1');
      expect(redis.del).toHaveBeenCalledWith('dict_cache_sys_yes_no');
    });
  });
});
