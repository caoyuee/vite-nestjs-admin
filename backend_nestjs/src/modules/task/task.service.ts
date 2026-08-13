/**
 * @file task.service.ts
 * @description 定时任务服务 - 任务列表、启停、执行日志
 *
 * 【启停机制说明】
 * 内置任务由 TaskCleanerService 的 @Cron 在应用启动时静态注册。
 * toggleTask 仅更新 cron_task.status（持久化启停状态），实际启停由
 * cleaner 每次执行前检查 DB 状态决定：停用任务直接跳过执行。
 * 不依赖 SchedulerRegistry 运行期增删 cron job（与 @Cron 静态注册冲突）。
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { TaskListQueryDto } from './dto/task-list-query.dto';
import { TaskLogQueryDto } from './dto/task-log-query.dto';

/** 执行日志数据 */
export interface TaskLogData {
  taskKey: string;
  taskName: string;
  startTime: Date;
  endTime: Date;
  duration: number;
  status: number;
  message?: string;
}

/**
 * 定时任务服务
 */
@Injectable()
export class TaskService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分页查询任务列表
   */
  async getTaskList(query: TaskListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.CronTaskWhereInput = { deleteTime: null };

    if (filters.taskName) where.taskName = { contains: filters.taskName };
    if (filters.taskKey) where.taskKey = { contains: filters.taskKey };
    if (filters.status !== undefined) where.status = filters.status;

    const [list, total] = await Promise.all([
      this.prisma.cronTask.findMany({
        where,
        orderBy: { createTime: 'asc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.cronTask.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 切换任务启停状态
   *
   * 仅更新 DB 状态；实际启停由 cleaner 执行前检查状态决定。
   */
  async toggleTask(id: number, status: number) {
    const task = await this.prisma.cronTask.findFirst({
      where: { id, deleteTime: null },
    });

    if (!task) {
      throw new NotFoundException('任务不存在');
    }

    const result = await this.prisma.cronTask.updateMany({
      where: { id, deleteTime: null },
      data: { status },
    });
    if (!result || result.count === 0) {
      throw new NotFoundException('更新任务状态失败');
    }

    return {
      code: 200,
      message: status === 1 ? '任务已启用' : '任务已停用',
      data: null,
    };
  }

  /**
   * 分页查询任务执行日志
   */
  async getTaskLogs(query: TaskLogQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.CronLogWhereInput = {};

    if (filters.taskKey) where.taskKey = filters.taskKey;
    if (filters.status !== undefined) where.status = filters.status;

    const [list, total] = await Promise.all([
      this.prisma.cronLog.findMany({
        where,
        orderBy: { createTime: 'desc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.cronLog.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 清空指定任务的执行日志（物理删除）
   */
  async clearTaskLogs(taskKey: string) {
    const result = await this.prisma.cronLog.deleteMany({
      where: { taskKey },
    });

    return {
      code: 200,
      message: `已清空 ${result.count} 条执行日志`,
      data: null,
    };
  }

  /**
   * 记录任务执行日志（供 cleaner 调用）
   */
  async recordLog(data: TaskLogData): Promise<void> {
    try {
      await this.prisma.cronLog.create({ data });
    } catch (err) {
      console.error('[定时任务] 写入执行日志失败:', err);
    }
  }

  /**
   * 查询启用状态的任务列表（供 cleaner 检查）
   */
  async getEnabledTasks() {
    return this.prisma.cronTask.findMany({
      where: { status: 1, deleteTime: null },
    });
  }

  /**
   * 按 taskKey 查询任务（供 cleaner 检查单个任务状态）
   */
  async findByKey(taskKey: string) {
    return this.prisma.cronTask.findFirst({
      where: { taskKey, deleteTime: null },
    });
  }
}
