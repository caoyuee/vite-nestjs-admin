/**
 * @file monitor.controller.ts
 * @description 系统监控控制器
 */

import {
  Controller,
  Get,
  Delete,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { MonitorService } from './monitor.service';
import { OnlineUserQueryDto } from './dto/online-user-query.dto';
import { CacheKeysQueryDto } from './dto/cache-keys-query.dto';

/**
 * 系统监控控制器
 */
@ApiTags('系统监控')
@Controller('api/system/monitor')
@UseGuards(JwtAuthGuard, PermissionsGuard)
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

  @Get('online')
  @ApiOperation({ summary: '在线用户列表' })
  getOnlineUserList(@Query() query: OnlineUserQueryDto) {
    return this.monitorService.getOnlineUserList(query);
  }

  @RequirePermission('system:online:forceLogout')
  @Delete('online/:userId')
  @OperationLog('在线用户')
  @ApiOperation({ summary: '强制下线' })
  forceLogout(@Param('userId') userId: string) {
    return this.monitorService.forceLogout(userId);
  }

  @Get('cache')
  @ApiOperation({ summary: '缓存监控概览' })
  getCacheInfo() {
    return this.monitorService.getCacheInfo();
  }

  @Get('cache/keys')
  @ApiOperation({ summary: '缓存 key 列表' })
  getCacheKeys(@Query() query: CacheKeysQueryDto) {
    return this.monitorService.getCacheKeys(query);
  }

  @RequirePermission('system:cache:delete')
  @Delete('cache/:key')
  @OperationLog('缓存监控')
  @ApiOperation({ summary: '删除缓存 key' })
  deleteCacheKey(@Param('key') key: string) {
    return this.monitorService.deleteCacheKey(decodeURIComponent(key));
  }
}
