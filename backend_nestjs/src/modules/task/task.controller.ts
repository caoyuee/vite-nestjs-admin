/**
 * @file task.controller.ts
 * @description 定时任务控制器
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { TaskListQueryDto } from './dto/task-list-query.dto';
import { TaskLogQueryDto } from './dto/task-log-query.dto';
import { ToggleTaskDto } from './dto/toggle-task.dto';
import { TaskService } from './task.service';

/**
 * 定时任务控制器
 */
@ApiTags('定时任务')
@Controller('api/system/tasks')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class TaskController {
  constructor(private readonly taskService: TaskService) {}

  @Get()
  @ApiOperation({ summary: '获取任务列表' })
  getTaskList(@Query() query: TaskListQueryDto) {
    return this.taskService.getTaskList(query);
  }

  @RequirePermission('system:task:edit')
  @Put(':id/status')
  @OperationLog('定时任务')
  @ApiOperation({ summary: '切换任务启停状态' })
  toggleTask(@Param('id') id: string, @Body() toggleTaskDto: ToggleTaskDto) {
    return this.taskService.toggleTask(Number(id), toggleTaskDto.status);
  }

  @Get(':taskKey/logs')
  @ApiOperation({ summary: '获取任务执行日志' })
  getTaskLogs(
    @Param('taskKey') taskKey: string,
    @Query() query: TaskLogQueryDto,
  ) {
    return this.taskService.getTaskLogs({ ...query, taskKey });
  }

  @RequirePermission('system:task:delete')
  @Delete(':taskKey/logs')
  @OperationLog('定时任务')
  @ApiOperation({ summary: '清空任务执行日志' })
  clearTaskLogs(@Param('taskKey') taskKey: string) {
    return this.taskService.clearTaskLogs(taskKey);
  }
}
