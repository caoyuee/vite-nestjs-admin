/**
 * @file task-cleaner.service.ts
 * @description 定时清理服务 - 任务动作的具体执行实现
 *
 * 【职责边界】
 * - 本服务只实现动作分发与清理逻辑（由 TaskSchedulerService 的 cron 回调调用）
 * - 调度注册/启停由 TaskSchedulerService 管理；任务数据 CRUD 由 TaskService 管理
 *
 * 【动作类型】
 * - clean_operation_log:清理过期操作日志(config.retainDays,默认 30)
 * - clean_login_log:清理过期登录日志(config.retainDays,默认 30)
 * - clean_temp_file:扫描上传目录过期文件(config.retainDays,默认 7,仅统计不删除)
 * - clean_task_log:清理任务执行日志(config.keepCount,默认 1000)
 */

import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../../common/services/prisma.service';

/** 临时文件上传根目录 */
const UPLOAD_ROOT = path.join(process.cwd(), 'resource', 'upload');

/** 任务动作参数(从 cron_task.config 解析) */
export interface TaskActionConfig {
  retainDays?: number;
  keepCount?: number;
}

/** 任务动作上下文(供状态检查与日志记录) */
export interface TaskActionContext {
  taskKey: string;
  taskName: string;
}

@Injectable()
export class TaskCleanerService {
  private readonly logger = new Logger(TaskCleanerService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * 执行任务动作:检查启停状态 → 分发动作 → 记录执行日志
   */
  async executeTaskAction(
    task: { taskKey: string; taskName: string; actionType: string },
    config: TaskActionConfig | null,
  ): Promise<void> {
    const startTime = new Date();
    const dbTask = await this.prisma.cronTask.findFirst({
      where: { taskKey: task.taskKey, deleteTime: null },
    });
    const endTime = new Date();
    const duration = endTime.getTime() - startTime.getTime();

    // 任务未注册或已停用:跳过执行
    if (!dbTask || dbTask.status !== 1) {
      await this.recordLog(
        task,
        startTime,
        duration,
        0,
        dbTask ? '任务已停用，跳过执行' : '任务未注册，跳过执行',
      );
      this.logger.warn(`[${task.taskName}] 已停用或未注册，跳过`);
      return;
    }

    try {
      const message = await this.dispatch(task.actionType, config);
      await this.recordLog(
        task,
        startTime,
        new Date().getTime() - startTime.getTime(),
        1,
        message,
      );
      this.logger.log(`[${task.taskName}] ${message}`);
    } catch (err) {
      await this.recordLog(
        task,
        startTime,
        new Date().getTime() - startTime.getTime(),
        0,
        err instanceof Error ? err.message : '执行失败',
      );
      this.logger.error(`[${task.taskName}] 执行失败: ${String(err)}`);
    }
  }

  /** 记录执行日志 */
  private async recordLog(
    task: { taskKey: string; taskName: string },
    startTime: Date,
    duration: number,
    status: number,
    message: string,
  ): Promise<void> {
    try {
      await this.prisma.cronLog.create({
        data: {
          taskKey: task.taskKey,
          taskName: task.taskName,
          startTime,
          endTime: new Date(),
          duration,
          status,
          message,
        },
      });
    } catch (err) {
      this.logger.error('[定时任务] 写入执行日志失败:', err);
    }
  }

  /** 动作分发 */
  private async dispatch(
    actionType: string,
    config: TaskActionConfig | null,
  ): Promise<string> {
    switch (actionType) {
      case 'clean_operation_log':
        return this.cleanOperationLogData(config?.retainDays ?? 30);
      case 'clean_login_log':
        return this.cleanLoginLogData(config?.retainDays ?? 30);
      case 'clean_temp_file':
        return this.cleanTempFileData(config?.retainDays ?? 7);
      case 'clean_task_log':
        return this.cleanTaskLogData(config?.keepCount ?? 1000);
      default:
        throw new Error(`未知任务动作类型: ${actionType}`);
    }
  }

  /** 清理过期操作日志 */
  private async cleanOperationLogData(retainDays: number): Promise<string> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - retainDays);
    const result = await this.prisma.operationLog.deleteMany({
      where: { createTime: { lt: cutoff } },
    });
    return `已清理 ${result.count} 条过期操作日志`;
  }

  /** 清理过期登录日志 */
  private async cleanLoginLogData(retainDays: number): Promise<string> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - retainDays);
    const result = await this.prisma.loginLog.deleteMany({
      where: { createTime: { lt: cutoff } },
    });
    return `已清理 ${result.count} 条过期登录日志`;
  }

  /** 扫描上传目录过期文件(仅统计不删除,避免误删在用数据) */
  private cleanTempFileData(retainDays: number): string {
    const cutoff = Date.now() - retainDays * 24 * 60 * 60 * 1000;
    if (!fs.existsSync(UPLOAD_ROOT)) {
      return '上传目录不存在，跳过';
    }
    let expired = 0;
    const walk = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else {
          const stat = fs.statSync(full);
          if (stat.mtimeMs < cutoff) {
            expired++;
          }
        }
      }
    };
    walk(UPLOAD_ROOT);
    return `扫描完成：上传目录中 ${expired} 个文件超过 ${retainDays} 天（未删除，需人工确认孤儿）`;
  }

  /** 清理任务执行日志(保留最近 keepCount 条) */
  private async cleanTaskLogData(keepCount: number): Promise<string> {
    const keepIds = await this.prisma.cronLog.findMany({
      orderBy: { createTime: 'desc' },
      take: keepCount,
      select: { id: true },
    });
    const keepIdSet = new Set(keepIds.map((item) => item.id));
    const allIds = await this.prisma.cronLog.findMany({ select: { id: true } });
    const deleteIds = allIds
      .filter((item) => !keepIdSet.has(item.id))
      .map((item) => item.id);
    if (deleteIds.length === 0) {
      return `执行日志无需清理（${keepCount} 条以内）`;
    }
    const result = await this.prisma.cronLog.deleteMany({
      where: { id: { in: deleteIds } },
    });
    return `已清理 ${result.count} 条过期执行日志`;
  }
}
