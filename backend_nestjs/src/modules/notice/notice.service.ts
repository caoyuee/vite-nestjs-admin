/**
 * @file notice.service.ts
 * @description 通知公告服务 - 处理公告发布、用户查看等业务逻辑
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 * - 发布时从当前用户（JWT）取 userId，再查 user 表取姓名作为 publisherName
 */

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { DataScopeService } from '../../common/services/data-scope.service';
import { ExcelService } from '../../common/services/excel.service';
import dayjs from 'dayjs';
import { Prisma } from '../../generated/prisma/client';
import type { JwtPayload } from '../../common/interfaces/response.interface';
import { CreateNoticeDto } from './dto/create-notice.dto';
import { NoticeListQueryDto } from './dto/notice-list-query.dto';
import { PublicNoticeQueryDto } from './dto/public-notice-query.dto';
import { UpdateNoticeDto } from './dto/update-notice.dto';
import { sanitizeRichText } from '../../utils/sanitize-html.util';

type CurrentUser = Pick<JwtPayload, 'sub' | 'username'>;

/**
 * 通知公告服务
 */
@Injectable()
export class NoticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScopeService: DataScopeService,
    private readonly excelService: ExcelService,
  ) {}

  /**
   * 管理端分页查询公告列表
   */
  async getNoticeList(query: NoticeListQueryDto, userId: string) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.NoticeWhereInput = { deleteTime: null };

    if (filters.title) where.title = { contains: filters.title };
    if (filters.type) where.type = filters.type;
    if (filters.status !== undefined) where.status = filters.status;

    Object.assign(where, await this.buildNoticeScopeFilter(userId));

    const [list, total] = await Promise.all([
      this.prisma.notice.findMany({
        where,
        orderBy: [{ isTop: 'desc' }, { createTime: 'desc' }],
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notice.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 构建管理端公告数据权限过滤(列表与导出共用)
   */
  private async buildNoticeScopeFilter(userId: string) {
    // 数据权限:管理端仅可见范围内用户发布的公告(公开接口 getPublicNotices 不过滤)
    const scope = await this.dataScopeService.resolveScope(userId);
    return this.dataScopeService.buildOwnerWhere(scope, 'publisherId');
  }

  /**
   * 导出公告列表(遵循数据权限,不分页,上限 10 万行)
   */
  async exportNoticeList(query: NoticeListQueryDto, userId: string) {
    const { pageNum: _pageNum, pageSize: _pageSize, ...filters } = query;
    const where: Prisma.NoticeWhereInput = { deleteTime: null };
    if (filters.title) where.title = { contains: filters.title };
    if (filters.type) where.type = filters.type;
    if (filters.status !== undefined) where.status = filters.status;
    Object.assign(where, await this.buildNoticeScopeFilter(userId));

    const rows = await this.prisma.notice.findMany({
      where,
      orderBy: [{ isTop: 'desc' }, { createTime: 'desc' }],
      take: 100000,
    });

    const statusText: Record<number, string> = {
      0: '草稿',
      1: '已发布',
      2: '已下线',
    };
    const columns = [
      { header: 'ID', key: 'id', width: 8 },
      { header: '标题', key: 'title', width: 30 },
      { header: '类型', key: 'type', width: 10 },
      {
        header: '置顶',
        key: 'isTopText',
        width: 8,
        formatter: (r: (typeof rows)[number]) => (r.isTop ? '是' : '否'),
      },
      {
        header: '状态',
        key: 'statusText',
        width: 10,
        formatter: (r: (typeof rows)[number]) =>
          statusText[r.status] ?? String(r.status),
      },
      { header: '发布人', key: 'publisherName', width: 12 },
      {
        header: '发布时间',
        key: 'publishTimeText',
        width: 20,
        formatter: (r: (typeof rows)[number]) =>
          r.publishTime
            ? dayjs(r.publishTime).format('YYYY-MM-DD HH:mm:ss')
            : '',
      },
      { header: '浏览量', key: 'viewCount', width: 10 },
    ];
    const buffer = await this.excelService.exportToBuffer(
      columns,
      rows,
      '通知公告',
    );
    return { buffer, filename: `通知公告_${dayjs().format('YYYYMMDD')}.xlsx` };
  }

  /**
   * 用户端分页查询已发布公告（置顶优先）
   */
  async getPublicNotices(query: PublicNoticeQueryDto) {
    const { pageNum = 1, pageSize = 10 } = query;
    const where: Prisma.NoticeWhereInput = {
      status: 1,
      deleteTime: null,
    };

    const [list, total] = await Promise.all([
      this.prisma.notice.findMany({
        where,
        orderBy: [{ isTop: 'desc' }, { publishTime: 'desc' }],
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notice.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 管理端获取公告详情（任意状态）
   */
  async getNoticeDetail(id: number) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: notice,
    };
  }

  /**
   * 用户端获取公告详情（仅已发布，浏览数 +1）
   */
  /**
   * 标记公告已读(用户级,幂等)
   *
   * @param userId 用户 ID
   * @param noticeId 公告 ID
   */
  async markAsRead(userId: number, noticeId: number) {
    const notice = await this.prisma.notice.findFirst({
      where: { id: noticeId, deleteTime: null },
      select: { id: true },
    });
    if (!notice) {
      throw new NotFoundException('公告不存在');
    }

    // 幂等:重复标记不报错(unique 约束冲突时忽略)
    await this.prisma.noticeRead.upsert({
      where: { userId_noticeId: { userId, noticeId } },
      update: {},
      create: { userId, noticeId },
    });

    return { code: 200, message: '已标记已读', data: null };
  }

  /**
   * 当前用户的公告未读数
   *
   * @description 未读数 = 已发布公告数 - 已读数(仅统计未删除公告)
   * @param userId 用户 ID
   */
  async getUnreadCount(userId: number) {
    const [publishedCount, readCount] = await Promise.all([
      this.prisma.notice.count({ where: { status: 1, deleteTime: null } }),
      this.prisma.noticeRead.count({ where: { userId } }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { unreadCount: Math.max(0, publishedCount - readCount) },
    };
  }

  async getPublicNoticeDetail(id: number) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, status: 1, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在或未发布');
    }

    await this.prisma.notice.updateMany({
      where: { id, status: 1, deleteTime: null },
      data: { viewCount: { increment: 1 } },
    });

    return {
      code: 200,
      message: 'success',
      data: { ...notice, viewCount: notice.viewCount + 1 },
    };
  }

  /**
   * 创建公告
   */
  async createNotice(createNoticeDto: CreateNoticeDto, user: CurrentUser) {
    const publishData = await this.buildPublishFields(
      createNoticeDto.status,
      user,
    );

    await this.prisma.notice.create({
      data: {
        title: createNoticeDto.title,
        content: sanitizeRichText(createNoticeDto.content),
        type: createNoticeDto.type ?? 'notice',
        isTop: createNoticeDto.isTop ?? false,
        status: createNoticeDto.status ?? 0,
        ...publishData,
      },
    });

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑公告
   */
  async updateNotice(
    id: number,
    updateNoticeDto: UpdateNoticeDto,
    user: CurrentUser,
  ) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在');
    }

    const updateData: Prisma.NoticeUpdateManyMutationInput = {};
    if (updateNoticeDto.title !== undefined)
      updateData.title = updateNoticeDto.title;
    if (updateNoticeDto.content !== undefined)
      updateData.content = sanitizeRichText(updateNoticeDto.content);
    if (updateNoticeDto.type !== undefined)
      updateData.type = updateNoticeDto.type;
    if (updateNoticeDto.isTop !== undefined)
      updateData.isTop = updateNoticeDto.isTop;

    // 状态变化：若编辑后为已发布且原状态非已发布，补充发布人/时间
    if (updateNoticeDto.status !== undefined) {
      updateData.status = updateNoticeDto.status;
      if (updateNoticeDto.status === 1 && notice.status !== 1) {
        const publish = await this.getPublisher(user);
        updateData.publisherId = publish.publisherId;
        updateData.publisherName = publish.publisherName;
        updateData.publishTime = new Date();
      }
    }

    const result = await this.prisma.notice.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新公告失败');
    }

    return {
      code: 200,
      message: '公告更新成功',
      data: null,
    };
  }

  /**
   * 切换公告状态
   */
  async updateStatus(id: number, status: number, user: CurrentUser) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在');
    }

    const updateData: Prisma.NoticeUpdateManyMutationInput = { status };

    // 发布时写入发布人/发布时间（仅当原状态非已发布，避免覆盖原发布人）
    if (status === 1 && notice.status !== 1) {
      const publish = await this.getPublisher(user);
      updateData.publisherId = publish.publisherId;
      updateData.publisherName = publish.publisherName;
      updateData.publishTime = new Date();
    }

    const result = await this.prisma.notice.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('状态更新失败');
    }

    return {
      code: 200,
      message: '状态更新成功',
      data: null,
    };
  }

  /**
   * 切换公告置顶
   */
  async updateTop(id: number, isTop: boolean) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new NotFoundException('公告不存在');
    }

    const result = await this.prisma.notice.updateMany({
      where: { id, deleteTime: null },
      data: { isTop },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('置顶更新失败');
    }

    return {
      code: 200,
      message: '置顶更新成功',
      data: null,
    };
  }

  /**
   * 删除公告（软删除）
   */
  async deleteNotice(id: number) {
    const notice = await this.prisma.notice.findFirst({
      where: { id, deleteTime: null },
    });

    if (!notice) {
      throw new BadRequestException('该公告不存在');
    }

    const result = await this.prisma.notice.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除公告失败');
    }

    return {
      code: 200,
      message: '公告删除成功',
      data: null,
    };
  }

  /**
   * 构建发布信息（发布人姓名/ID/时间）
   */
  private async buildPublishFields(
    status: number | undefined,
    user: CurrentUser,
  ) {
    // publisherName 为数据库非空字段，草稿也需写入创建人姓名；publishTime 仅在发布时写入
    const publish = await this.getPublisher(user);
    if (status !== 1) {
      return {
        publisherId: publish.publisherId,
        publisherName: publish.publisherName,
      };
    }
    return publish;
  }

  /**
   * 查询当前用户的姓名作为发布人
   */
  private async getPublisher(user: CurrentUser) {
    const publisherId = Number(user.sub);
    const publisher = await this.prisma.user.findFirst({
      where: { id: publisherId, deleteTime: null },
    });

    return {
      publisherId,
      publisherName: publisher?.name ?? user.username,
      publishTime: new Date(),
    };
  }
}
