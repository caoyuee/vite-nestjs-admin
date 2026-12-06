/**
 * 菜单控制器
 *
 * 【控制器的作用】
 * 控制器负责处理 HTTP 请求，类似于前端的 API 路由处理函数
 * 它接收请求，调用 Service 处理业务逻辑，然后返回响应
 *
 * 【类比前端】
 * - Controller ≈ Vue Router 的路由守卫 + API 处理函数
 * - @Get() ≈ router.get('/path', handler)
 * - @Post() ≈ router.post('/path', handler)
 * - @Body() ≈ ctx.request.body（Koa）或 req.body（Express）
 * - @Query() ≈ ctx.query（Koa）或 req.query（Express）
 */

import {
  Controller,
  Get, // 处理 GET 请求
  Post, // 处理 POST 请求
  Put, // 处理 PUT 请求
  Delete, // 处理 DELETE 请求
  Body, // 获取请求体数据
  Param, // 获取 URL 路径参数
  Query, // 获取 URL 查询参数
  UseGuards, // 使用守卫（中间件）
} from '@nestjs/common';
// Swagger 装饰器，用于生成 API 文档
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { MenuService } from './menu.service';
import { CreateMenuDto } from './dto/create-menu.dto';
import { UpdateMenuDto } from './dto/update-menu.dto';
import { MenuListQueryDto } from './dto/menu-list-query.dto';
// JWT 认证守卫，验证用户是否已登录
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { RequireMenu } from '../../common/decorators/require-menu.decorator';
// 当前用户装饰器，获取当前登录用户信息
import { CurrentUser } from '../../common/decorators/current-user.decorator';
// 操作日志装饰器，标记需要记录操作日志的写操作
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import type { JwtPayload } from '../../common/interfaces/response.interface';

/**
 * 菜单控制器
 *
 * @class SystemMenuController
 * @description 按统一接口契约暴露 `/api/system/menus` 菜单资源接口。
 */
@ApiTags('菜单')
@Controller('api/system/menus')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class SystemMenuController {
  /**
   * 构造函数
   *
   * @param menuService - 菜单业务服务
   */
  constructor(private readonly menuService: MenuService) {}

  /**
   * 获取当前用户可访问菜单
   */
  @Get('current')
  @ApiOperation({ summary: '获取当前用户菜单' })
  async getCurrentMenus(@CurrentUser() user: JwtPayload) {
    return this.menuService.getCurrentUserMenus(user.roles);
  }

  /**
   * 获取全部菜单
   */
  @RequireMenu('menuManage')
  @Get()
  @ApiOperation({ summary: '获取全部菜单' })
  async getAllMenus(@Query() query: MenuListQueryDto) {
    return this.menuService.getAllMenus(query);
  }

  /**
   * 新增菜单
   */
  @RequirePermission('system:menu:add')
  @Post()
  @OperationLog('菜单管理')
  @ApiOperation({ summary: '新增菜单' })
  async createMenu(@Body() createMenuDto: CreateMenuDto) {
    return this.menuService.createMenu(createMenuDto);
  }

  /**
   * 编辑菜单
   */
  @RequirePermission('system:menu:edit')
  @Put(':id')
  @OperationLog('菜单管理')
  @ApiOperation({ summary: '编辑菜单' })
  async updateMenu(
    @Param('id') id: string,
    @Body() updateMenuDto: Omit<UpdateMenuDto, 'id'>,
  ) {
    return this.menuService.updateMenu({ ...updateMenuDto, id });
  }

  /**
   * 删除菜单
   */
  @RequirePermission('system:menu:delete')
  @Delete(':id')
  @OperationLog('菜单管理')
  @ApiOperation({ summary: '删除菜单' })
  async deleteMenu(@Param('id') id: string) {
    return this.menuService.deleteMenu(id);
  }
}
