/**
 * @file dashboard.controller.ts
 * @description 仪表盘控制器 - 首页统计聚合接口
 */

import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { DashboardService } from './dashboard.service';

/**
 * 仪表盘控制器
 */
@ApiTags('仪表盘')
@Controller('api/system/dashboard')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('stats')
  @ApiOperation({ summary: '首页统计聚合(卡片 + 登录趋势)' })
  getStats() {
    return this.dashboardService.getStats();
  }
}
