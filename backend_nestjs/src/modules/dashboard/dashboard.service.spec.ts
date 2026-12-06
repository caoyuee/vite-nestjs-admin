import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import { DashboardService } from './dashboard.service';

const createPrisma = () => ({
  user: { count: jest.fn() },
  notice: { count: jest.fn() },
  cronTask: { count: jest.fn() },
  loginLog: { count: jest.fn(), findMany: jest.fn() },
  operationLog: { count: jest.fn() },
});

const createTokenStore = () => ({
  listSessions: jest.fn().mockResolvedValue([{ userId: 1 }, { userId: 2 }]),
});

describe('DashboardService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let tokenStore: ReturnType<typeof createTokenStore>;
  let service: DashboardService;

  beforeEach(() => {
    prisma = createPrisma();
    tokenStore = createTokenStore();
    service = new DashboardService(
      prisma as unknown as PrismaService,
      tokenStore as unknown as TokenStoreService,
    );

    prisma.user.count.mockImplementation(({ where } = {}) => {
      return where?.createTime ? Promise.resolve(2) : Promise.resolve(10);
    });
    prisma.notice.count.mockImplementation(({ where } = {}) => {
      return where?.status === 1 ? Promise.resolve(8) : Promise.resolve(12);
    });
    prisma.cronTask.count.mockResolvedValue(4);
    prisma.loginLog.count.mockImplementation(({ where } = {}) => {
      if (where?.status === false) return Promise.resolve(3);
      return Promise.resolve(15);
    });
    prisma.operationLog.count.mockResolvedValue(20);
    // 近 7 天登录记录:今天 2 成功 1 失败,昨天 1 成功
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    prisma.loginLog.findMany.mockResolvedValue([
      { createTime: new Date(today.getTime() + 3600000), status: true },
      { createTime: new Date(today.getTime() + 7200000), status: true },
      { createTime: new Date(today.getTime() + 10800000), status: false },
      { createTime: new Date(yesterday.getTime() + 3600000), status: true },
    ]);
  });

  it('返回统计卡片与在线数', async () => {
    const result = await service.getStats();

    expect(result.data).toEqual(
      expect.objectContaining({
        userTotal: 10,
        userTodayNew: 2,
        noticeTotal: 12,
        noticePublished: 8,
        onlineCount: 2,
        loginToday: 15,
        loginFailToday: 3,
        operLogToday: 20,
        taskActive: 4,
      }),
    );
  });

  it('登录趋势覆盖近 7 天并按天聚合(缺失天补零)', async () => {
    const result = await service.getStats();

    const trend = result.data.loginTrend;
    expect(trend).toHaveLength(7);
    // 趋势按时间升序,最后一天是今天
    const today = new Date();
    const last = trend[6];
    expect(last.date).toBe(
      `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
    );
    expect(last.success).toBe(2);
    expect(last.fail).toBe(1);
    // 昨天索引 5:1 成功 0 失败
    expect(trend[5].success).toBe(1);
    expect(trend[5].fail).toBe(0);
    // 更早的天数补零
    expect(trend[0].success).toBe(0);
    expect(trend[0].fail).toBe(0);
  });
});
