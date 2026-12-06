/**
 * @file dashboard.service.ts
 * @description 仪表盘服务 - 首页统计卡片与登录趋势的聚合查询
 *
 * 数据来源：
 * - 用户/公告/任务计数:Prisma count(未软删除过滤)
 * - 登录趋势:近 7 天 login_log 查询后内存按天聚合(数据量小,避免 SQL 方言分组)
 * - 在线数:TokenStoreService 会话遍历
 */

import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';

/** 统计卡片项 */
export interface DashboardStats {
  userTotal: number;
  userTodayNew: number;
  noticeTotal: number;
  noticePublished: number;
  onlineCount: number;
  loginToday: number;
  loginFailToday: number;
  operLogToday: number;
  taskActive: number;
  /** 近 7 天登录趋势(升序,缺失天补零) */
  loginTrend: { date: string; success: number; fail: number }[];
}

/** 今天零点 */
function todayStart(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenStore: TokenStoreService,
  ) {}

  /**
   * 聚合首页统计数据
   */
  async getStats(): Promise<{
    code: number;
    message: string;
    data: DashboardStats;
  }> {
    const start = todayStart();
    const weekStart = new Date(start);
    weekStart.setDate(weekStart.getDate() - 6);

    const [
      userTotal,
      userTodayNew,
      noticeTotal,
      noticePublished,
      taskActive,
      loginToday,
      loginFailToday,
      operLogToday,
      weekLogs,
      sessions,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deleteTime: null } }),
      this.prisma.user.count({
        where: { deleteTime: null, createTime: { gte: start } },
      }),
      this.prisma.notice.count({ where: { deleteTime: null } }),
      this.prisma.notice.count({ where: { deleteTime: null, status: 1 } }),
      this.prisma.cronTask.count({ where: { deleteTime: null, status: 1 } }),
      this.prisma.loginLog.count({ where: { createTime: { gte: start } } }),
      this.prisma.loginLog.count({
        where: { createTime: { gte: start }, status: false },
      }),
      this.prisma.operationLog.count({ where: { createTime: { gte: start } } }),
      this.prisma.loginLog.findMany({
        where: { createTime: { gte: weekStart } },
        select: { createTime: true, status: true },
      }),
      this.tokenStore.listSessions(),
    ]);

    // 近 7 天登录趋势:按天聚合,缺失天补零
    const loginTrend: DashboardStats['loginTrend'] = [];
    for (let i = 6; i >= 0; i--) {
      const day = new Date(start);
      day.setDate(day.getDate() - i);
      const key = dayjs(day).format('YYYY-MM-DD');
      const dayLogs = weekLogs.filter(
        (l) => dayjs(l.createTime).format('YYYY-MM-DD') === key,
      );
      loginTrend.push({
        date: key,
        success: dayLogs.filter((l) => l.status).length,
        fail: dayLogs.filter((l) => !l.status).length,
      });
    }

    return {
      code: 200,
      message: 'success',
      data: {
        userTotal,
        userTodayNew,
        noticeTotal,
        noticePublished,
        onlineCount: sessions.length,
        loginToday,
        loginFailToday,
        operLogToday,
        taskActive,
        loginTrend,
      },
    };
  }
}
