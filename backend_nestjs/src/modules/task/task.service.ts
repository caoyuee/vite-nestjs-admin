/**
 * @file task.service.ts
 * @description 定时任务服务 - 任务 CRUD、启停、执行日志
 *
 * 【架构说明】
 * - 任务数据 CRUD 由本服务管理;调度注册/注销委托 TaskSchedulerService
 * - 任务记录与数据表状态双写:CRUD/启停时同步 SchedulerRegistry 的动态 cron job
 * - cron 回调由 TaskSchedulerService 触发,委托 TaskCleanerService 执行动作
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 */

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { PrismaService } from '../../common/services/prisma.service';
import { TaskSchedulerService } from './task-scheduler.service';
import { TaskListQueryDto } from './dto/task-list-query.dto';
import { TaskLogQueryDto } from './dto/task-log-query.dto';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { Prisma } from '../../generated/prisma/client';

/** 允许的任务动作类型(第一期仅清理类,扩展动作需代码支持) */
export const TASK_ACTIONS = [
  'clean_operation_log',
  'clean_login_log',
  'clean_temp_file',
  'clean_task_log',
] as const;

/**
 * 定时任务服务
 */
@Injectable()
export class TaskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly taskScheduler: TaskSchedulerService,
  ) {}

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
   * 创建任务(CRUD):校验唯一性/cron 合法性,入库并动态注册
   */
  async createTask(dto: CreateTaskDto) {
    // taskKey 唯一性(未删除)
    const dup = await this.prisma.cronTask.findFirst({
      where: { taskKey: dto.taskKey, deleteTime: null },
      select: { id: true },
    });
    if (dup) {
      throw new BadRequestException('任务标识已存在');
    }
    // 动作类型校验
    if (!TASK_ACTIONS.includes(dto.actionType as (typeof TASK_ACTIONS)[number])) {
      throw new BadRequestException('不支持的任务动作类型');
    }

    const created = await this.prisma.cronTask.create({
      data: {
        taskKey: dto.taskKey,
        taskName: dto.taskName,
        cron: dto.cron,
        status: 1,
        actionType: dto.actionType,
        config: (dto.config ?? undefined) as Prisma.InputJsonValue | undefined,
        description: dto.description ?? '',
      },
    });

    // 动态注册(cron 非法时 SchedulerRegistry/CronJob 抛错 → 400)
    try {
      this.taskScheduler.registerJobFromRecord(created as never);
    } catch (err) {
      // 注册失败回滚记录,避免留下不可执行的任务
      await this.prisma.cronTask.delete({ where: { id: created.id } });
      throw new BadRequestException(
        `cron 表达式非法或注册失败: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    return { code: 201, message: '任务创建成功', data: { id: created.id } };
  }

  /**
   * 编辑任务:更新属性并重建调度
   */
  async updateTask(id: number, dto: UpdateTaskDto) {
    const task = await this.prisma.cronTask.findFirst({
      where: { id, deleteTime: null },
    });
    if (!task) {
      throw new NotFoundException('任务不存在');
    }

    const updateData: Prisma.CronTaskUpdateManyMutationInput = {};
    if (dto.taskName !== undefined) updateData.taskName = dto.taskName;
    if (dto.cron !== undefined) updateData.cron = dto.cron;
    if (dto.actionType !== undefined) {
      if (!TASK_ACTIONS.includes(dto.actionType as (typeof TASK_ACTIONS)[number])) {
        throw new BadRequestException('不支持的任务动作类型');
      }
      updateData.actionType = dto.actionType;
    }
    if (dto.config !== undefined) {
      updateData.config = dto.config as Prisma.InputJsonValue;
    }
    if (dto.description !== undefined) updateData.description = dto.description;

    const result = await this.prisma.cronTask.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('任务更新失败');
    }

    // 重建调度(以最新记录为准)
    const updated = await this.prisma.cronTask.findFirst({
      where: { id, deleteTime: null },
    });
    if (updated) {
      try {
        if (updated.status === 1) {
          this.taskScheduler.registerJobFromRecord(updated as never);
        } else {
          this.taskScheduler.unregisterJob(updated.taskKey);
        }
      } catch (err) {
        throw new BadRequestException(
          `cron 表达式非法或注册失败: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return { code: 200, message: '任务更新成功', data: null };
  }

  /**
   * 删除任务(软删 + 注销调度 + 清执行日志)
   */
  async deleteTask(taskKey: string) {
    const task = await this.prisma.cronTask.findFirst({
      where: { taskKey, deleteTime: null },
    });
    if (!task) {
      throw new NotFoundException('任务不存在');
    }

    await this.prisma.cronTask.updateMany({
      where: { taskKey, deleteTime: null },
      data: { deleteTime: new Date() },
    });

    // 注销调度
    this.taskScheduler.unregisterJob(taskKey);
    // 清执行日志
    await this.prisma.cronLog.deleteMany({ where: { taskKey } });

    return { code: 200, message: '任务删除成功', data: null };
  }

  /**
   * 切换任务启停状态(持久化 + 同步动态调度)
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

    // 同步动态调度
    try {
      if (status === 1) {
        this.taskScheduler.registerJobFromRecord(task as never);
      } else {
        this.taskScheduler.unregisterJob(task.taskKey);
      }
    } catch (err) {
      throw new BadRequestException(
        `调度注册失败: ${err instanceof Error ? err.message : String(err)}`,
      );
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
}
