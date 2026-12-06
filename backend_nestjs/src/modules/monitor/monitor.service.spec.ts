import { BadRequestException } from '@nestjs/common';
import { Redis } from 'ioredis';
import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import { MonitorService } from './monitor.service';

/** ioredis multi mock 的最小形态(TokenStoreService 用) */
const createRedis = () => ({
  info: jest
    .fn()
    .mockResolvedValue(
      [
        '# Server',
        'redis_version:7.2.4',
        '# Clients',
        'connected_clients:5',
        '# Memory',
        'used_memory:1048576',
        'used_memory_human:1.00M',
        'used_memory_peak_human:2.00M',
        'maxmemory_human:0',
        '# Stats',
        'keyspace_hits:80',
        'keyspace_misses:20',
      ].join('\r\n'),
    ),
  dbsize: jest.fn().mockResolvedValue(42),
  scan: jest.fn().mockResolvedValue(['0', []]),
  type: jest.fn().mockResolvedValue('string'),
  get: jest.fn().mockResolvedValue('jwt-value'),
  hgetall: jest.fn().mockResolvedValue({ username: 'tom' }),
  ttl: jest.fn().mockResolvedValue(3600),
  del: jest.fn().mockResolvedValue(1),
});

describe('MonitorService 缓存监控', () => {
  let service: MonitorService;
  let redis: ReturnType<typeof createRedis>;
  let tokenStore: { listSessions: jest.Mock; removeSession: jest.Mock };

  beforeEach(() => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ version: 'PostgreSQL 16.4' }]),
    };
    redis = createRedis();
    tokenStore = {
      listSessions: jest.fn().mockResolvedValue([]),
      removeSession: jest.fn().mockResolvedValue(undefined),
    };
    service = new MonitorService(
      prisma as unknown as PrismaService,
      tokenStore as unknown as TokenStoreService,
      redis as unknown as Redis,
    );
  });

  it('缓存概览解析 info 与前缀计数', async () => {
    redis.scan.mockImplementation((cursor: string, _m: string, _p: string) =>
      Promise.resolve(
        cursor === '0' ? ['0', ['token_1', 'token_2']] : ['0', []],
      ),
    );

    const result = await service.getCacheInfo();
    const data = result.data;

    expect(data.redisVersion).toBe('7.2.4');
    expect(data.connectedClients).toBe(5);
    expect(data.dbSize).toBe(42);
    // 命中率 = 80 / (80 + 20) = 80%
    expect(data.hitRate).toBe(80);
    const tokenStat = data.prefixes.find(
      (p: { prefix: string }) => p.prefix === 'token_',
    );
    expect(tokenStat.count).toBe(2);
  });

  it('key 列表仅允许白名单前缀', async () => {
    await expect(
      service.getCacheKeys({ prefix: 'other_', pageNum: 1, pageSize: 10 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('key 列表返回类型/TTL/值预览并分页', async () => {
    redis.scan.mockImplementation((cursor: string, _m: string, _p: string) =>
      Promise.resolve(
        cursor === '0' ? ['0', ['token_1', 'token_info_1']] : ['0', []],
      ),
    );
    redis.type.mockImplementation((key: string) =>
      Promise.resolve(key.startsWith('token_info_') ? 'hash' : 'string'),
    );

    const result = await service.getCacheKeys({
      prefix: 'token_',
      pageNum: 1,
      pageSize: 10,
    });
    const list = result.data.list;

    // token_ 前缀查询须排除 token_info_1(glob 重叠防护)
    expect(result.data.total).toBe(1);
    expect(list[0]).toEqual(
      expect.objectContaining({
        key: 'token_1',
        type: 'string',
        value: 'jwt-value',
        ttl: 3600,
      }),
    );
  });

  it('token_ 前缀查询不混入 token_info_ 的 key', async () => {
    redis.scan.mockImplementation((_c: string, _m: string, pattern: string) =>
      Promise.resolve(
        // 模拟 redis glob:token_* 会同时匹配 token_info_1
        pattern === 'token_*'
          ? ['0', ['token_1', 'token_info_1']]
          : ['0', ['token_info_1']],
      ),
    );
    redis.type.mockResolvedValue('string');
    redis.get.mockResolvedValue('jwt');

    const result = await service.getCacheKeys({
      prefix: 'token_',
      pageNum: 1,
      pageSize: 10,
    });

    expect(result.data.total).toBe(1);
    expect(result.data.list[0].key).toBe('token_1');
  });

  it('删除 key 校验白名单', async () => {
    await expect(service.deleteCacheKey('evil_key')).rejects.toThrow(
      BadRequestException,
    );
    const result = await service.deleteCacheKey('token_9');
    expect(redis.del).toHaveBeenCalledWith('token_9');
    expect(result.data.deleted).toBe(1);
  });
});

describe('MonitorService', () => {
  let service: MonitorService;
  let tokenStore: {
    listSessions: jest.Mock;
    removeSession: jest.Mock;
  };

  beforeEach(() => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ version: 'PostgreSQL 16.4' }]),
    };
    tokenStore = {
      listSessions: jest.fn().mockResolvedValue([]),
      removeSession: jest.fn().mockResolvedValue(undefined),
    };
    service = new MonitorService(
      prisma as unknown as PrismaService,
      tokenStore as unknown as TokenStoreService,
      createRedis() as unknown as Redis,
    );
  });

  it('在线用户列表按 username 过滤并倒序分页', async () => {
    tokenStore.listSessions.mockResolvedValue([
      {
        userId: 1,
        username: 'admin',
        name: '管理员',
        ip: '1.1.1.1',
        browser: 'Chrome',
        os: 'Windows',
        loginTime: '2026-12-05T09:00:00.000Z',
        ttl: 100,
      },
      {
        userId: 2,
        username: 'tom',
        name: '汤姆',
        ip: '2.2.2.2',
        browser: 'Firefox',
        os: 'macOS',
        loginTime: '2026-12-05T10:00:00.000Z',
        ttl: 200,
      },
      {
        userId: 3,
        username: 'tommy',
        name: '汤米',
        ip: '3.3.3.3',
        browser: 'Edge',
        os: 'Linux',
        loginTime: '2026-12-05T08:00:00.000Z',
        ttl: 300,
      },
    ]);

    const result = await service.getOnlineUserList({
      pageNum: 1,
      pageSize: 10,
      username: 'tom',
    });

    expect(result.data.total).toBe(2);
    expect(
      result.data.list.map((u: { username: string }) => u.username),
    ).toEqual(['tom', 'tommy']);
  });

  it('在线用户列表分页正确', async () => {
    tokenStore.listSessions.mockResolvedValue(
      Array.from({ length: 3 }, (_, i) => ({
        userId: i + 1,
        username: `user${i + 1}`,
        name: `用户${i + 1}`,
        ip: '1.1.1.1',
        browser: 'Chrome',
        os: 'Windows',
        loginTime: `2026-12-05T0${i}:00:00.000Z`,
        ttl: 100,
      })),
    );

    const result = await service.getOnlineUserList({ pageNum: 2, pageSize: 2 });

    expect(result.data.total).toBe(3);
    expect(result.data.list).toHaveLength(1);
    expect(result.data.pageNum).toBe(2);
  });

  it('强退删除目标用户会话', async () => {
    await service.forceLogout('9');
    expect(tokenStore.removeSession).toHaveBeenCalledWith('9');
  });

  it('returns server info with valid ranges', async () => {
    const info = await service.getServerInfo();

    expect(info.cpu.usage).toBeGreaterThanOrEqual(0);
    expect(info.cpu.usage).toBeLessThanOrEqual(100);
    expect(info.memory.total).toBeGreaterThan(0);
    expect(info.memory.usage).toBeGreaterThanOrEqual(0);
    expect(info.memory.usage).toBeLessThanOrEqual(100);
    expect(info.disk.total).toBeGreaterThan(0);
    expect(info.disk.usage).toBeGreaterThanOrEqual(0);
    expect(info.disk.usage).toBeLessThanOrEqual(100);
    expect(Array.isArray(info.loadAvg)).toBe(true);
    expect(info.platform).toBeTruthy();
    expect(info.arch).toBeTruthy();
    expect(info.hostname).toBeTruthy();
    expect(info.uptime).toBeGreaterThan(0);
  });

  it('returns app info with fields', async () => {
    const info = await service.getAppInfo();

    expect(info.name).toBeTruthy();
    expect(info.version).toBeTruthy();
    expect(info.nodeVersion).toBeTruthy();
    expect(info.env).toBeTruthy();
    expect(info.port).toBeTruthy();
    expect(info.dbType).toBe('PostgreSQL');
    expect(info.dbVersion).toContain('PostgreSQL');
    expect(info.startTime).toBeTruthy();
    expect(info.runtime).toBeGreaterThan(0);
  });
});
