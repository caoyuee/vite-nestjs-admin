/**
 * @file task-scheduler.service.ts
 * @description 任务调度服务 - 动态注册/注销/更新定时任务(SchedulerRegistry)
 *
 * 【职责边界】
 * - 启动时播种内置任务 + 动态注册全部启用任务
 * - 提供 registerJob/unregisterJob/updateJob 供 CRUD 调用
 * - cron 回调:检查任务启停状态 → 委托 TaskCleanerService 执行动作 → 记录执行日志
 *
 * 【依赖链】TaskService(CRUD) → 本服务 → TaskCleanerService(动作执行),无循环。
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { PrismaService } from '../../common/services/prisma.service';
import { TaskCleanerService, TaskActionConfig } from './task-cleaner.service';

/** 内置任务种子(应用启动时播种,含动作类型与参数) */
const BUILTIN_TASKS = [
  {
    taskKey: 'clean_operation_log',
    taskName: '清理过期操作日志',
    cron: '0 02 * * *',
    actionType: 'clean_operation_log',
    config: { retainDays: 30 },
    description: '每天 2 点清理 30 天前的操作日志',
  },
  {
    taskKey: 'clean_login_log',
    taskName: '清理过期登录日志',
    cron: '0 03 * * *',
    actionType: 'clean_login_log',
    config: { retainDays: 30 },
    description: '每天 3 点清理 30 天前的登录日志',
  },
  {
    taskKey: 'clean_temp_file',
    taskName: '清理过期临时文件',
    cron: '0 04 * * *',
    actionType: 'clean_temp_file',
    config: { retainDays: 7 },
    description: '每天 4 点扫描 7 天前的上传临时文件',
  },
  {
    taskKey: 'clean_task_log',
    taskName: '清理任务执行日志',
    cron: '0 05 * * *',
    actionType: 'clean_task_log',
    config: { keepCount: 1000 },
    description: '每天 5 点清理执行日志，仅保留最近 1000 条',
  },
];

/** 调度层的任务记录(cron_task 行) */
export interface ScheduledTaskRecord {
  taskKey: string;
  taskName: string;
  cron: string;
  actionType: string;
  config: TaskActionConfig | null;
  status: number;
}

@Injectable()
export class TaskSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(TaskSchedulerService.name);

  constructor(
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly prisma: PrismaService,
    private readonly cleaner: TaskCleanerService,
  ) {}

  /** 启动时:播种内置任务 + 动态注册全部启用任务 */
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
          actionType: task.actionType,
          config: task.config,
          description: task.description,
        },
      });
    }
    this.logger.log(`已播种 ${BUILTIN_TASKS.length} 个内置定时任务`);

    const tasks = await this.prisma.cronTask.findMany({
      where: { deleteTime: null, status: 1 },
    });
    let registered = 0;
    for (const task of tasks) {
      try {
        this.registerJob(task.taskKey, task.cron, task as ScheduledTaskRecord);
        registered++;
      } catch (err) {
        this.logger.error(`[${task.taskKey}] 注册失败: ${String(err)}`);
      }
    }
    this.logger.log(`已动态注册 ${registered} 个定时任务`);
  }

  /**
   * 注册定时任务(cron 表达式非法时抛错,由调用方转 400)
   */
  registerJob(taskKey: string, cron: string, task: ScheduledTaskRecord): void {
    // 幂等:已存在同名任务先注销
    this.unregisterJob(taskKey);
    const job = new CronJob(cron, () => this.runTask(task));
    this.schedulerRegistry.addCronJob(taskKey, job);
    job.start();
  }

  /**
   * 以 cron_task 记录注册调度(CRUD 创建/编辑/启停时调用)
   */
  registerJobFromRecord(record: {
    taskKey: string;
    cron: string;
    taskName?: string;
    actionType?: string;
    config?: unknown;
    status?: number;
  }): void {
    this.registerJob(record.taskKey, record.cron, {
      taskKey: record.taskKey,
      taskName: record.taskName ?? record.taskKey,
      cron: record.cron,
      actionType: record.actionType ?? 'clean_operation_log',
      config: (record.config as TaskActionConfig | null) ?? null,
      status: record.status ?? 1,
    });
  }

  /**
   * 注销定时任务(不存在时静默忽略)
   */
  unregisterJob(taskKey: string): void {
    try {
      this.schedulerRegistry.deleteCronJob(taskKey);
    } catch {
      // 任务不存在,忽略
    }
  }

  /**
   * cron 回调:检查启停状态 → 执行动作 → 记录日志
   */
  private async runTask(task: ScheduledTaskRecord): Promise<void> {
    await this.cleaner.executeTaskAction(
      {
        taskKey: task.taskKey,
        taskName: task.taskName,
        actionType: task.actionType,
      },
      task.config,
    );
  }
}
