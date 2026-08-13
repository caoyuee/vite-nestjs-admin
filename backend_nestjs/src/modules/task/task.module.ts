/**
 * @file task.module.ts
 * @description 定时任务模块定义
 */
import { Module } from '@nestjs/common';
import { TaskController } from './task.controller';
import { TaskService } from './task.service';
import { TaskCleanerService } from './task-cleaner.service';

@Module({
  controllers: [TaskController],
  providers: [TaskService, TaskCleanerService],
  exports: [TaskService],
})
export class TaskModule {}
