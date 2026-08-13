/**
 * @file task-cleaner.service.ts
 * @description 定时清理服务 - 内置清理类定时任务
 *
 * 【启停机制】
 * 每个任务执行前读取 cron_task.status：
 * - 启用（status=1）:执行清理并写执行日志
 * - 停用（status=0）:跳过执行，仅记录"任务已停用"日志
 *
 * 【保留期】
 * - 操作日志/登录日志：保留 30 天
 * - 临时文件：resource/upload 下超过 7 天的文件
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../../common/services/prisma.service';
import { TaskService } from './task.service';

/** 操作日志/登录日志保留天数 */
const LOG_RETENTION_DAYS = 30;
/** 临时文件保留天数 */
const TEMP_FILE_RETENTION_DAYS = 7;
/** 执行日志保留条数 */
const LOG_KEEP_COUNT = 1000;
/** 上传文件根目录 */
const UPLOAD_ROOT = path.join(process.cwd(), 'resource', 'upload');

/**
 * 内置任务定义
 *
 * cron 值与 @Cron 装饰器中的 CronExpression 保持一致：
 * EVERY_DAY_AT_2AM='0 02 * * *'、EVERY_DAY_AT_3AM='0 03 * * *'、EVERY_DAY_AT_4AM='0 04 * * *'
 */
const BUILTIN_TASKS = [
  {
    taskKey: 'clean_operation_log',
    taskName: '清理过期操作日志',
    cron: '0 02 * * *',
    description: '每天 2 点清理 30 天前的操作日志',
  },
  {
    taskKey: 'clean_login_log',
    taskName: '清理过期登录日志',
    cron: '0 03 * * *',
    description: '每天 3 点清理 30 天前的登录日志',
  },
  {
    taskKey: 'clean_temp_file',
    taskName: '清理过期临时文件',
    cron: '0 04 * * *',
    description: '每天 4 点扫描 7 天前的上传临时文件',
  },
  {
    taskKey: 'clean_task_log',
    taskName: '清理任务执行日志',
    cron: '0 05 * * *',
    description: '每天 5 点清理执行日志，仅保留最近 1000 条',
  },
];

/**
 * 定时清理服务
 */
@Injectable()
export class TaskCleanerService implements OnModuleInit {
  private readonly logger = new Logger(TaskCleanerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly taskService: TaskService,
  ) {}

  /**
   * 应用启动时初始化内置任务种子数据
   */
  async onModuleInit() {
    for (const task of BUILTIN_TASKS) {
      await this.prisma.cronTask.upsert({
        where: { taskKey: task.taskKey },
        update: {},
        create: {
          taskKey: task.taskKey,
          taskName: task.taskName,
          cron: task.cron,
          status: 1,
          description: task.description,
        },
      });
    }
    this.logger.log(`已初始化 ${BUILTIN_TASKS.length} 个内置定时任务`);
  }

  /**
   * 清理过期操作日志（每天 2 点）
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM, { name: 'clean_operation_log' })
  async cleanOperationLog() {
    const taskKey = 'clean_operation_log';
    const startTime = new Date();
    await this.runCleanTask(
      taskKey,
      '清理过期操作日志',
      startTime,
      async () => {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - LOG_RETENTION_DAYS);
        const result = await this.prisma.operationLog.deleteMany({
          where: { createTime: { lt: cutoff } },
        });
        return `已清理 ${result.count} 条过期操作日志`;
      },
    );
  }

  /**
   * 清理过期登录日志（每天 3 点）
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'clean_login_log' })
  async cleanLoginLog() {
    const taskKey = 'clean_login_log';
    const startTime = new Date();
    await this.runCleanTask(
      taskKey,
      '清理过期登录日志',
      startTime,
      async () => {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - LOG_RETENTION_DAYS);
        const result = await this.prisma.loginLog.deleteMany({
          where: { createTime: { lt: cutoff } },
        });
        return `已清理 ${result.count} 条过期登录日志`;
      },
    );
  }

  /**
   * 扫描上传目录中超过保留期的文件（每天 4 点）
   *
   * 注意：resource/upload 为永久上传存储（头像、公告图片等），
   * 且本模块无孤儿文件判定机制，因此仅统计不删除，避免误删在用数据。
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM, { name: 'clean_temp_file' })
  async cleanTempFile() {
    const taskKey = 'clean_temp_file';
    const startTime = new Date();
    await this.runCleanTask(taskKey, '清理过期临时文件', startTime, () => {
      const cutoff =
        Date.now() - TEMP_FILE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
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
      return `扫描完成：上传目录中 ${expired} 个文件超过 ${TEMP_FILE_RETENTION_DAYS} 天（未删除，需人工确认孤儿）`;
    });
  }

  /**
   * 清理过期任务执行日志（每天 5 点）
   *
   * 保留最近 LOG_KEEP_COUNT 条执行日志，删除更早的记录，避免日志无限增长。
   */
  @Cron(CronExpression.EVERY_DAY_AT_5AM, { name: 'clean_task_log' })
  async cleanTaskLog() {
    const taskKey = 'clean_task_log';
    const startTime = new Date();
    await this.runCleanTask(
      taskKey,
      '清理任务执行日志',
      startTime,
      async () => {
        // 查询第 LOG_KEEP_COUNT 条之后的记录并删除
        const keepIds = await this.prisma.cronLog.findMany({
          orderBy: { createTime: 'desc' },
          take: LOG_KEEP_COUNT,
          select: { id: true },
        });
        const keepIdSet = new Set(keepIds.map((item) => item.id));
        const allIds = await this.prisma.cronLog.findMany({
          select: { id: true },
        });
        const deleteIds = allIds
          .filter((item) => !keepIdSet.has(item.id))
          .map((item) => item.id);
        if (deleteIds.length === 0) {
          return `执行日志无需清理（${LOG_KEEP_COUNT} 条以内）`;
        }
        const result = await this.prisma.cronLog.deleteMany({
          where: { id: { in: deleteIds } },
        });
        return `已清理 ${result.count} 条过期执行日志`;
      },
    );
  }

  /**
   * 通用清理执行器：检查任务状态、执行、写日志
   */
  private async runCleanTask(
    taskKey: string,
    taskName: string,
    startTime: Date,
    action: () => string | Promise<string>,
  ) {
    const task = await this.taskService.findByKey(taskKey);
    const endTime = new Date();
    const duration = endTime.getTime() - startTime.getTime();

    // 任务未注册或已停用：跳过执行
    if (!task || task.status !== 1) {
      await this.taskService.recordLog({
        taskKey,
        taskName,
        startTime,
        endTime,
        duration,
        status: 0,
        message: task ? '任务已停用，跳过执行' : '任务未注册，跳过执行',
      });
      this.logger.warn(`[${taskName}] 已停用或未注册，跳过`);
      return;
    }

    try {
      const message = await action();
      await this.taskService.recordLog({
        taskKey,
        taskName,
        startTime,
        endTime: new Date(),
        duration: new Date().getTime() - startTime.getTime(),
        status: 1,
        message,
      });
      this.logger.log(`[${taskName}] ${message}`);
    } catch (err) {
      await this.taskService.recordLog({
        taskKey,
        taskName,
        startTime,
        endTime: new Date(),
        duration: new Date().getTime() - startTime.getTime(),
        status: 0,
        message: err instanceof Error ? err.message : '执行失败',
      });
      this.logger.error(`[${taskName}] 执行失败: ${String(err)}`);
    }
  }
}
