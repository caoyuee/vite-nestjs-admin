/**
 * @file notice.controller.ts
 * @description 通知公告控制器（管理端 + 用户端）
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
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { RequireMenu } from '../../common/decorators/require-menu.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { SkipResponse } from '../../common/decorators/skip-response.decorator';
import type { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import type { JwtPayload } from '../../common/interfaces/response.interface';
import { CreateNoticeDto } from './dto/create-notice.dto';
import { NoticeListQueryDto } from './dto/notice-list-query.dto';
import { PublicNoticeQueryDto } from './dto/public-notice-query.dto';
import { UpdateNoticeDto } from './dto/update-notice.dto';
import { UpdateNoticeStatusDto } from './dto/update-notice-status.dto';
import { UpdateNoticeTopDto } from './dto/update-notice-top.dto';
import { NoticeService } from './notice.service';

/**
 * 通知公告控制器
 *
 * 管理端路由 `/api/system/notices`，用户端路由 `/api/system/notices/public`。
 * 注意：public 子路由必须声明在 :id 之前，避免被 :id 捕获。
 */
@ApiTags('通知公告')
@Controller('api/system/notices')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class NoticeController {
  constructor(private readonly noticeService: NoticeService) {}

  /**
   * 用户端：已发布公告列表（公开，但保持 JwtAuthGuard 统一鉴权）
   */
  @Get('public')
  @Public()
  @ApiOperation({ summary: '用户端已发布公告列表' })
  getPublicNotices(@Query() query: PublicNoticeQueryDto) {
    return this.noticeService.getPublicNotices(query);
  }

  /**
   * 用户端：已发布公告详情（浏览数 +1）
   */
  @Get('public/:id')
  @Public()
  @ApiOperation({ summary: '用户端已发布公告详情' })
  getPublicNoticeDetail(@Param('id') id: string) {
    return this.noticeService.getPublicNoticeDetail(Number(id));
  }

  /**
   * 管理端：公告列表
   */
  @RequireMenu('noticeManage')
  @Get()
  @ApiOperation({ summary: '获取公告列表' })
  getNoticeList(
    @Query() query: NoticeListQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.noticeService.getNoticeList(query, user.sub);
  }

  /**
   * 管理端：导出公告列表(遵循数据权限)
   */
  @RequirePermission('system:notice:export')
  @Post('export')
  @OperationLog('通知公告')
  @ApiOperation({ summary: '导出公告列表' })
  @SkipResponse()
  async exportNoticeList(
    @Body() query: NoticeListQueryDto,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.noticeService.exportNoticeList(
      query,
      user.sub,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="notices.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.end(buffer);
  }

  /**
   * 标记公告已读(当前用户,幂等)
   */
  @Post(':id/read')
  @ApiOperation({ summary: '标记公告已读' })
  markAsRead(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.noticeService.markAsRead(Number(user.sub), Number(id));
  }

  /**
   * 当前用户的公告未读数
   */
  @Get('unread-count')
  @ApiOperation({ summary: '获取公告未读数' })
  getUnreadCount(@CurrentUser() user: JwtPayload) {
    return this.noticeService.getUnreadCount(Number(user.sub));
  }

  /**
   * 管理端：公告详情
   */
  @Get(':id')
  @ApiOperation({ summary: '获取公告详情' })
  getNoticeDetail(@Param('id') id: string) {
    return this.noticeService.getNoticeDetail(Number(id));
  }

  /**
   * 管理端：创建公告
   */
  @RequirePermission('system:notice:add')
  @Post()
  @OperationLog('通知公告管理')
  @ApiOperation({ summary: '创建公告' })
  createNotice(
    @Body() createNoticeDto: CreateNoticeDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.noticeService.createNotice(createNoticeDto, user);
  }

  /**
   * 管理端：编辑公告
   */
  @RequirePermission('system:notice:edit')
  @Put(':id')
  @OperationLog('通知公告管理')
  @ApiOperation({ summary: '编辑公告' })
  updateNotice(
    @Param('id') id: string,
    @Body() updateNoticeDto: UpdateNoticeDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.noticeService.updateNotice(Number(id), updateNoticeDto, user);
  }

  /**
   * 管理端：切换公告状态
   */
  @RequirePermission('system:notice:edit')
  @Put(':id/status')
  @OperationLog('通知公告管理')
  @ApiOperation({ summary: '切换公告状态' })
  updateStatus(
    @Param('id') id: string,
    @Body() updateNoticeStatusDto: UpdateNoticeStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.noticeService.updateStatus(
      Number(id),
      updateNoticeStatusDto.status,
      user,
    );
  }

  /**
   * 管理端：切换公告置顶
   */
  @RequirePermission('system:notice:edit')
  @Put(':id/top')
  @OperationLog('通知公告管理')
  @ApiOperation({ summary: '切换公告置顶' })
  updateTop(
    @Param('id') id: string,
    @Body() updateNoticeTopDto: UpdateNoticeTopDto,
  ) {
    return this.noticeService.updateTop(Number(id), updateNoticeTopDto.isTop);
  }

  /**
   * 管理端：删除公告
   */
  @RequirePermission('system:notice:delete')
  @Delete(':id')
  @OperationLog('通知公告管理')
  @ApiOperation({ summary: '删除公告' })
  deleteNotice(@Param('id') id: string) {
    return this.noticeService.deleteNotice(Number(id));
  }
}
