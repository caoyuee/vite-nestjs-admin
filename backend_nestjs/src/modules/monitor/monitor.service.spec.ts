import { PrismaService } from '../../common/services/prisma.service';
import { MonitorService } from './monitor.service';

describe('MonitorService', () => {
  let service: MonitorService;

  beforeEach(() => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ version: 'PostgreSQL 16.4' }]),
    };
    service = new MonitorService(prisma as unknown as PrismaService);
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
