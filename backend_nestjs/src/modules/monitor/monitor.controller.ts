/**
 * @file monitor.controller.ts
 * @description 系统监控控制器
 */

import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { MonitorService } from './monitor.service';

/**
 * 系统监控控制器
 */
@ApiTags('系统监控')
@Controller('api/system/monitor')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class MonitorController {
  constructor(private readonly monitorService: MonitorService) {}

  @Get('server')
  @ApiOperation({ summary: '获取服务器状态' })
  getServerInfo() {
    return this.monitorService.getServerInfo();
  }

  @Get('app')
  @ApiOperation({ summary: '获取应用信息' })
  getAppInfo() {
    return this.monitorService.getAppInfo();
  }
}
