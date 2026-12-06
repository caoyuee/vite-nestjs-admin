/**
 * 权限服务
 *
 * 【业务说明】
 * 提供权限数据的查询功能
 * 权限数据通常由系统初始化时预设，不需要动态创建
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤
 */

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TokenStoreService } from '../../common/services/token-store.service';
import { PrismaService } from '../../common/services/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { AuthQueryDto } from './dto/auth-query.dto';

/**
 * 权限服务类
 */
@Injectable()
export class AuthPermissionService {
  /**
   * 构造函数 - 注入 PrismaService
   *
   * @param prisma - Prisma 数据库服务（全局模块提供）
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenStore: TokenStoreService,
  ) {}

  /**
   * 获取权限列表
   *
   * @param query - 查询参数
   * @returns 权限列表
   *
   * 【业务流程】
   * 1. 如果指定了类型，按类型筛选
   * 2. 否则查询所有权限
   *
   * 【权限类型说明】
   * - button: 按钮权限
   * - proTable: 表格列权限
   * - 其他自定义类型
   */
  async getAuthBtns(query: AuthQueryDto) {
    const {
      pageNum = 1,
      pageSize = 10,
      type,
      name,
      permission,
      menuId,
    } = query;
    // 兼容旧前端使用的 btn，同时统一新规则为 button
    const normalizedType = type === 'btn' ? 'button' : type;

    // 根据查询参数构建筛选条件
    const where: Prisma.AuthWhereInput = { deleteTime: null };
    if (normalizedType) where.type = normalizedType;
    if (name) where.name = { contains: name };
    if (permission) where.permission = { contains: permission };
    if (menuId) where.menuId = menuId;

    // findMany + count 替代 findAndCount
    const [result, total] = await Promise.all([
      this.prisma.auth.findMany({
        where,
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
        orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
      }),
      this.prisma.auth.count({ where }),
    ]);

    // 如果没有数据，返回空数组
    if (!result || result.length === 0) {
      return {
        code: 200,
        message: '未找到权限数据',
        data: { list: [], total: 0, pageNum, pageSize },
      };
    }

    return {
      code: 200,
      message: '查询成功',
      data: { list: result, total, pageNum, pageSize },
    };
  }

  /**
   * 创建按钮权限
   *
   * 校验:权限标识唯一(未删除)、所属菜单存在。
   */
  async createAuth(dto: {
    name: string;
    permission: string;
    menuId: number;
    type?: string;
    description?: string;
    sort?: number;
  }) {
    const dup = await this.prisma.auth.findFirst({
      where: { permission: dto.permission, deleteTime: null },
      select: { id: true },
    });
    if (dup) {
      throw new BadRequestException('权限标识已存在');
    }
    const menu = await this.prisma.menu.findFirst({
      where: { id: dto.menuId, deleteTime: null },
      select: { id: true },
    });
    if (!menu) {
      throw new BadRequestException('所属菜单不存在');
    }
    await this.prisma.auth.create({
      data: {
        sort: dto.sort ?? 0,
        name: dto.name,
        permission: dto.permission,
        type: dto.type ?? 'button',
        description: dto.description ?? dto.name,
        menuId: dto.menuId,
      },
    });
    // 按钮权限变更影响权限缓存,全量失效
    await this.tokenStore.invalidateAllCaches();
    return { code: 201, message: '创建成功', data: null };
  }

  /**
   * 更新按钮权限(部分更新)
   *
   * 校验:权限存在;标识唯一时排除自身;菜单存在。
   */
  async updateAuth(
    id: string,
    dto: {
      name?: string;
      permission?: string;
      menuId?: number;
      type?: string;
      description?: string;
      sort?: number;
    },
  ) {
    const auth = await this.prisma.auth.findFirst({
      where: { id: Number(id), deleteTime: null },
      select: { id: true, permission: true, menuId: true },
    });
    if (!auth) {
      throw new NotFoundException('权限不存在');
    }
    if (dto.permission && dto.permission !== auth.permission) {
      const dup = await this.prisma.auth.findFirst({
        where: { permission: dto.permission, deleteTime: null },
        select: { id: true },
      });
      if (dup) {
        throw new BadRequestException('权限标识已存在');
      }
    }
    if (dto.menuId !== undefined && dto.menuId !== auth.menuId) {
      const menu = await this.prisma.menu.findFirst({
        where: { id: dto.menuId, deleteTime: null },
        select: { id: true },
      });
      if (!menu) {
        throw new BadRequestException('所属菜单不存在');
      }
    }
    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.permission !== undefined) data.permission = dto.permission;
    if (dto.menuId !== undefined) data.menuId = dto.menuId;
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.sort !== undefined) data.sort = dto.sort;
    const result = await this.prisma.auth.updateMany({
      where: { id: Number(id), deleteTime: null },
      data,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('权限更新失败');
    }
    // 按钮权限变更影响权限缓存,全量失效
    await this.tokenStore.invalidateAllCaches();
    return { code: 200, message: '更新成功', data: null };
  }

  /**
   * 删除按钮权限(软删除)
   */
  async deleteAuth(id: string) {
    const auth = await this.prisma.auth.findFirst({
      where: { id: Number(id), deleteTime: null },
      select: { id: true },
    });
    if (!auth) {
      throw new NotFoundException('权限不存在');
    }
    await this.prisma.auth.updateMany({
      where: { id: Number(id), deleteTime: null },
      data: { deleteTime: new Date() },
    });
    // 按钮权限变更影响权限缓存,全量失效
    await this.tokenStore.invalidateAllCaches();
    return { code: 200, message: '删除成功', data: null };
  }
}
