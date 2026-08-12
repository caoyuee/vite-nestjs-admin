/**
 * @file post.service.ts
 * @description 岗位服务 - 处理岗位管理业务逻辑
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 */

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { CreatePostDto } from './dto/create-post.dto';
import { PostListQueryDto } from './dto/post-list-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';

/**
 * 岗位服务
 */
@Injectable()
export class PostService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分页查询岗位列表
   */
  async getPostList(query: PostListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.PostWhereInput = { deleteTime: null };

    if (filters.name) {
      where.name = { contains: filters.name };
    }
    if (filters.code) {
      where.code = { contains: filters.code };
    }
    if (filters.status !== undefined) {
      where.status = filters.status;
    }

    const [list, total] = await Promise.all([
      this.prisma.post.findMany({
        where,
        orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.post.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 获取岗位详情
   */
  async getPostDetail(id: number) {
    const post = await this.prisma.post.findFirst({
      where: { id, deleteTime: null },
    });

    if (!post) {
      throw new NotFoundException('岗位不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: post,
    };
  }

  /**
   * 创建岗位
   */
  async createPost(createPostDto: CreatePostDto) {
    await this.assertCodeAvailable(createPostDto.code);

    await this.prisma.post.create({
      data: {
        name: createPostDto.name,
        code: createPostDto.code,
        sort: createPostDto.sort ?? 0,
        status: createPostDto.status ?? true,
        remark: createPostDto.remark ?? null,
      },
    });

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑岗位
   */
  async updatePost(id: number, updatePostDto: UpdatePostDto) {
    const post = await this.prisma.post.findFirst({
      where: { id, deleteTime: null },
    });

    if (!post) {
      throw new NotFoundException('岗位不存在');
    }

    if (
      updatePostDto.code !== undefined &&
      updatePostDto.code !== post.code
    ) {
      await this.assertCodeAvailable(updatePostDto.code, id);
    }

    const updateData: Prisma.PostUpdateManyMutationInput = {};
    if (updatePostDto.name !== undefined) updateData.name = updatePostDto.name;
    if (updatePostDto.code !== undefined) updateData.code = updatePostDto.code;
    if (updatePostDto.sort !== undefined) updateData.sort = updatePostDto.sort;
    if (updatePostDto.status !== undefined)
      updateData.status = updatePostDto.status;
    if (updatePostDto.remark !== undefined)
      updateData.remark = updatePostDto.remark || null;

    const result = await this.prisma.post.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新岗位失败');
    }

    return {
      code: 200,
      message: '岗位更新成功',
      data: null,
    };
  }

  /**
   * 删除岗位（软删除）
   */
  async deletePost(id: number) {
    const post = await this.prisma.post.findFirst({
      where: { id, deleteTime: null },
    });

    if (!post) {
      throw new BadRequestException('该岗位不存在');
    }

    // 校验岗位下是否存在未删除的用户引用
    const referencedUser = await this.prisma.user.findFirst({
      where: { postId: id, deleteTime: null },
    });
    if (referencedUser) {
      throw new BadRequestException('该岗位下存在用户，不能删除');
    }

    const result = await this.prisma.post.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除岗位失败');
    }

    return {
      code: 200,
      message: '岗位删除成功',
      data: null,
    };
  }

  /**
   * 校验岗位编码是否唯一
   */
  private async assertCodeAvailable(code: string, excludeId?: number) {
    const existing = await this.prisma.post.findFirst({
      where: { code, deleteTime: null },
    });

    if (existing && existing.id !== excludeId) {
      throw new BadRequestException('岗位编码已存在');
    }
  }
}
