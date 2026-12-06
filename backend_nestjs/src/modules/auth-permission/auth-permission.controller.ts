/**
 * 权限控制器
 *
 * 【业务说明】
 * 提供权限数据的查询接口
 * 主要用于管理后台的权限配置
 *
 * 【类比前端】
 * 这些接口用于：
 * - 权限管理页面：展示所有权限
 * - 角色授权页面：选择要分配的权限
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthPermissionService } from './auth-permission.service';
import { AuthQueryDto } from './dto/auth-query.dto';
import { CreateAuthDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

/**
 * 权限控制器
 *
 * @class SystemPermissionController
 * @description 按统一接口契约暴露 `/api/system/permissions` 权限资源接口。
 */
@ApiTags('权限')
@Controller('api/system/permissions')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SystemPermissionController {
  /**
   * 构造函数
   *
   * @param authPermissionService - 权限业务服务
   */
  constructor(private readonly authPermissionService: AuthPermissionService) {}

  /**
   * 获取权限列表
   */
  @Get()
  @ApiOperation({ summary: '获取权限列表' })
  async getPermissions(@Query() query: AuthQueryDto) {
    return this.authPermissionService.getAuthBtns(query);
  }

  /**
   * 创建按钮权限
   */
  @Post()
  @OperationLog('权限管理')
  @ApiOperation({ summary: '创建按钮权限' })
  async createAuth(@Body() dto: CreateAuthDto) {
    return this.authPermissionService.createAuth(dto);
  }

  /**
   * 更新按钮权限
   */
  @Put(':id')
  @OperationLog('权限管理')
  @ApiOperation({ summary: '更新按钮权限' })
  async updateAuth(@Param('id') id: string, @Body() dto: UpdateAuthDto) {
    return this.authPermissionService.updateAuth(id, dto);
  }

  /**
   * 删除按钮权限(软删除)
   */
  @Delete(':id')
  @OperationLog('权限管理')
  @ApiOperation({ summary: '删除按钮权限' })
  async deleteAuth(@Param('id') id: string) {
    return this.authPermissionService.deleteAuth(id);
  }
}
