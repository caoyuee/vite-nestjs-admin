/**
 * 角色控制器
 *
 * 【业务说明】
 * 角色管理相关的 API 接口：
 * - 创建角色
 * - 获取角色列表
 * - 获取当前用户的角色权限信息
 * - 删除角色
 * - 为角色授权
 *
 * 【类比前端】
 * 这些接口对应角色管理页面的功能：
 * - 角色列表页：增删改查角色
 * - 角色授权页：配置角色的菜单和按钮权限
 */

import {
  Controller,
  Get, // 处理 GET 请求
  Post, // 处理 POST 请求
  Put, // 处理 PUT 请求
  Delete, // 处理 DELETE 请求
  Body, // 获取请求体
  Param, // 获取路径参数
  Query, // 获取查询参数
  UseGuards, // 使用守卫
  Res, // 直写响应(文件流导出)
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { RoleService } from './role.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { RoleListQueryDto } from './dto/role-list-query.dto';
import { RolePermissionDto } from './dto/role-permission.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { RequireMenu } from '../../common/decorators/require-menu.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { SkipResponse } from '../../common/decorators/skip-response.decorator';
import type { JwtPayload } from '../../common/interfaces/response.interface';

/**
 * 角色控制器
 *
 * @class SystemRoleController
 * @description 按统一接口契约暴露 `/api/system/roles` 资源路由。
 */
@ApiTags('角色')
@Controller('api/system/roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class SystemRoleController {
  /**
   * 构造函数
   *
   * @param roleService - 角色业务服务
   */
  constructor(private readonly roleService: RoleService) {}

  /**
   * 获取角色列表
   */
  @RequireMenu('roleManage')
  @Get()
  @ApiOperation({ summary: '获取角色列表' })
  async getRoleList(@Query() query: RoleListQueryDto) {
    return this.roleService.getRoleList(query);
  }

  /**
   * 导出角色列表
   */
  @RequirePermission('system:role:export')
  @Post('export')
  @OperationLog('角色管理')
  @ApiOperation({ summary: '导出角色列表' })
  @SkipResponse()
  async exportRoles(@Body() query: RoleListQueryDto, @Res() res: Response) {
    const { buffer, filename } = await this.roleService.exportRoles(query);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="roles.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.end(buffer);
  }

  /**
   * 新增角色
   */
  @RequirePermission('system:role:add')
  @Post()
  @OperationLog('角色管理')
  @ApiOperation({ summary: '新增角色' })
  async createRole(@Body() createRoleDto: CreateRoleDto) {
    return this.roleService.createRole(createRoleDto);
  }

  /**
   * 编辑角色
   */
  @RequirePermission('system:role:edit')
  @Put(':id')
  @OperationLog('角色管理')
  @ApiOperation({ summary: '编辑角色' })
  async updateRole(
    @Param('id') id: string,
    @Body() updateRoleDto: UpdateRoleDto,
  ) {
    return this.roleService.updateRole(id, updateRoleDto);
  }

  /**
   * 删除角色
   */
  @RequirePermission('system:role:delete')
  @Delete(':id')
  @OperationLog('角色管理')
  @ApiOperation({ summary: '删除角色' })
  async deleteRole(@Param('id') id: string) {
    return this.roleService.deleteRole(id);
  }

  /**
   * 获取当前用户角色权限
   */
  @Get('current-permissions')
  @ApiOperation({ summary: '获取当前用户角色权限' })
  async getRoleInfo(@CurrentUser() user: JwtPayload) {
    return this.roleService.getRoleInfo(user.sub);
  }

  /**
   * 更新角色权限
   */
  @RequirePermission('system:role:auth')
  @Put(':id/permissions')
  @OperationLog('角色管理')
  @ApiOperation({ summary: '更新角色权限' })
  async setRolePermission(
    @Param('id') id: string,
    @Body() rolePermissionDto: Omit<RolePermissionDto, 'id'>,
  ) {
    return this.roleService.setRolePermissionById(id, rolePermissionDto);
  }
}
