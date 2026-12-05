import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import { MonitorService } from './monitor.service';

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
    );
  });

  it('在线用户列表按 username 过滤并倒序分页', async () => {
    tokenStore.listSessions.mockResolvedValue([
      { userId: 1, username: 'admin', name: '管理员', ip: '1.1.1.1', browser: 'Chrome', os: 'Windows', loginTime: '2026-12-05T09:00:00.000Z', ttl: 100 },
      { userId: 2, username: 'tom', name: '汤姆', ip: '2.2.2.2', browser: 'Firefox', os: 'macOS', loginTime: '2026-12-05T10:00:00.000Z', ttl: 200 },
      { userId: 3, username: 'tommy', name: '汤米', ip: '3.3.3.3', browser: 'Edge', os: 'Linux', loginTime: '2026-12-05T08:00:00.000Z', ttl: 300 },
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
