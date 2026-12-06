/**
 * 日志控制器
 *
 * 【业务说明】
 * 提供日志查询和清理的 API 接口：
 * - 系统日志（文件日志）：查询与清理
 * - 登录日志（login_log）：查询与清空
 * - 操作日志（operation_log）：查询与清空
 *
 * 【路由分组】
 * 统一前缀 `/api/system/logs`，符合接口契约中的日志分组。
 */

import {
  Body,
  Controller,
  Get,
  Res,
  Post,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { LogService } from './log.service';
import { LogQueryDto } from './dto/log-query.dto';
import { ClearLogDto } from './dto/clear-log.dto';
import { LoginLogQueryDto } from './dto/login-log-query.dto';
import { OperationLogQueryDto } from './dto/operation-log-query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SkipResponse } from '../../common/decorators/skip-response.decorator';
import type { Response } from 'express';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import type { JwtPayload } from '../../common/interfaces/response.interface';

/**
 * 日志控制器
 *
 * @class SystemLogController
 * @description 按统一接口契约暴露 `/api/system/logs` 日志接口。
 */
@ApiTags('日志')
@Controller('api/system/logs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class SystemLogController {
  /**
   * 构造函数
   *
   * @param logService - 日志业务服务
   */
  constructor(private readonly logService: LogService) {}

  /**
   * 获取系统日志（文件日志）
   */
  @Get()
  @ApiOperation({ summary: '获取系统日志' })
  getLogs(@Query() query: LogQueryDto) {
    const result = this.logService.getLogs(query);
    return {
      code: 200,
      message: '获取成功',
      data: result,
    };
  }

  /**
   * 清空系统日志（文件日志）
   */
  @RequirePermission('system:syslog:clear')
  @Delete()
  @OperationLog('系统日志')
  @ApiOperation({ summary: '清空系统日志' })
  clearLogs(@Query() query: ClearLogDto, @CurrentUser() _user: JwtPayload) {
    const result = this.logService.clearLogs(query);
    return {
      code: 200,
      message: `成功清理 ${result.deletedCount} 个日志文件`,
      data: result,
    };
  }

  /**
   * 分页查询登录日志
   */
  @Get('login')
  @ApiOperation({ summary: '分页查询登录日志' })
  async getLoginLogs(
    @Query() query: LoginLogQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.logService.getLoginLogs(query, user.sub);
    return {
      code: 200,
      message: '获取成功',
      data: result,
    };
  }

  /**
   * 导出登录日志(遵循数据权限)
   */
  @RequirePermission('system:loginlog:export')
  @Post('login/export')
  @OperationLog('登录日志')
  @ApiOperation({ summary: '导出登录日志' })
  @SkipResponse()
  async exportLoginLogs(
    @Body() query: LoginLogQueryDto,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.logService.exportLoginLogs(
      query,
      user.sub,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="login-logs.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.end(buffer);
  }

  /**
   * 清空登录日志
   */
  @RequirePermission('system:loginlog:clear')
  @Delete('login')
  @OperationLog('登录日志')
  @ApiOperation({ summary: '清空登录日志' })
  async clearLoginLogs(@CurrentUser() _user: JwtPayload) {
    await this.logService.clearLoginLogs();
    return {
      code: 200,
      message: '清空成功',
      data: null,
    };
  }

  /**
   * 分页查询操作日志
   */
  @Get('operation')
  @ApiOperation({ summary: '分页查询操作日志' })
  async getOperationLogs(
    @Query() query: OperationLogQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.logService.getOperationLogs(query, user.sub);
    return {
      code: 200,
      message: '获取成功',
      data: result,
    };
  }

  /**
   * 导出操作日志(遵循数据权限)
   */
  @RequirePermission('system:operlog:export')
  @Post('operation/export')
  @OperationLog('操作日志')
  @ApiOperation({ summary: '导出操作日志' })
  @SkipResponse()
  async exportOperationLogs(
    @Body() query: OperationLogQueryDto,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.logService.exportOperationLogs(
      query,
      user.sub,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="operation-logs.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.end(buffer);
  }

  /**
   * 清空操作日志
   */
  @RequirePermission('system:operlog:clear')
  @Delete('operation')
  @OperationLog('操作日志')
  @ApiOperation({ summary: '清空操作日志' })
  async clearOperationLogs(@CurrentUser() _user: JwtPayload) {
    await this.logService.clearOperationLogs();
    return {
      code: 200,
      message: '清空成功',
      data: null,
    };
  }
}
