/**
 * @file department.service.ts
 * @description 部门服务 - 处理部门管理业务逻辑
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
import { Prisma, Department } from '../../generated/prisma/client';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { DepartmentListQueryDto } from './dto/department-list-query.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

export type DepartmentTreeItem = {
  id: number;
  parentId: number;
  name: string;
  code: string;
  sort: number;
  leader: string | null;
  phone: string | null;
  email: string | null;
  status: boolean;
  remark: string | null;
  createTime: Date | null;
  updateTime: Date | null;
  deleteTime: Date | null;
  children?: DepartmentTreeItem[];
};

/**
 * 部门服务
 */
@Injectable()
export class DepartmentService {
  /**
   * 构造函数 - 注入 PrismaService
   *
   * @param prisma - Prisma 数据库服务（全局模块提供）
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 获取部门树列表
   */
  async getDepartmentList(query: DepartmentListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.DepartmentWhereInput = { deleteTime: null };

    // 模糊查询：TypeORM Like(`%x%`) 对应 Prisma contains
    if (filters.name) {
      where.name = { contains: filters.name };
    }
    if (filters.code) {
      where.code = { contains: filters.code };
    }
    if (filters.status !== undefined) {
      where.status = filters.status;
    }

    // findMany + count 替代 findAndCount
    const departments = await this.prisma.department.findMany({
      where,
      orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
    });
    const total = await this.prisma.department.count({ where });

    return {
      code: 200,
      message: 'success',
      data: {
        list: this.buildDepartmentTree(departments),
        total,
        pageNum,
        pageSize,
      },
    };
  }

  /**
   * 获取部门详情
   */
  async getDepartmentDetail(id: number) {
    const department = await this.prisma.department.findFirst({
      where: { id, deleteTime: null },
    });

    if (!department) {
      throw new NotFoundException('部门不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: department,
    };
  }

  /**
   * 创建部门
   */
  async createDepartment(createDepartmentDto: CreateDepartmentDto) {
    await this.assertCodeAvailable(createDepartmentDto.code);

    await this.prisma.department.create({
      data: {
        name: createDepartmentDto.name,
        code: createDepartmentDto.code,
        parentId: createDepartmentDto.parentId ?? 0,
        sort: createDepartmentDto.sort ?? 0,
        leader: createDepartmentDto.leader ?? null,
        phone: createDepartmentDto.phone ?? null,
        email: createDepartmentDto.email ?? null,
        status: createDepartmentDto.status ?? true,
        remark: createDepartmentDto.remark ?? null,
      },
    });

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑部门
   */
  async updateDepartment(id: number, updateDepartmentDto: UpdateDepartmentDto) {
    const department = await this.prisma.department.findFirst({
      where: { id, deleteTime: null },
    });

    if (!department) {
      throw new NotFoundException('部门不存在');
    }

    if (
      updateDepartmentDto.parentId !== undefined &&
      updateDepartmentDto.parentId === id
    ) {
      throw new BadRequestException('上级部门不能选择自身');
    }

    if (
      updateDepartmentDto.code !== undefined &&
      updateDepartmentDto.code !== department.code
    ) {
      await this.assertCodeAvailable(updateDepartmentDto.code, id);
    }

    const updateData: Prisma.DepartmentUpdateManyMutationInput = {};
    if (updateDepartmentDto.parentId !== undefined)
      updateData.parentId = updateDepartmentDto.parentId;
    if (updateDepartmentDto.name !== undefined)
      updateData.name = updateDepartmentDto.name;
    if (updateDepartmentDto.code !== undefined)
      updateData.code = updateDepartmentDto.code;
    if (updateDepartmentDto.sort !== undefined)
      updateData.sort = updateDepartmentDto.sort;
    if (updateDepartmentDto.leader !== undefined)
      updateData.leader = updateDepartmentDto.leader || null;
    if (updateDepartmentDto.phone !== undefined)
      updateData.phone = updateDepartmentDto.phone || null;
    if (updateDepartmentDto.email !== undefined)
      updateData.email = updateDepartmentDto.email || null;
    if (updateDepartmentDto.status !== undefined)
      updateData.status = updateDepartmentDto.status;
    if (updateDepartmentDto.remark !== undefined)
      updateData.remark = updateDepartmentDto.remark || null;

    const result = await this.prisma.department.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新部门失败');
    }

    return {
      code: 200,
      message: '部门更新成功',
      data: null,
    };
  }

  /**
   * 删除部门
   */
  async deleteDepartment(id: number) {
    const department = await this.prisma.department.findFirst({
      where: { id, deleteTime: null },
    });

    if (!department) {
      throw new BadRequestException('该部门不存在');
    }

    const child = await this.prisma.department.findFirst({
      where: { parentId: id, deleteTime: null },
    });

    if (child) {
      throw new BadRequestException('该部门下存在子部门，不能删除');
    }

    // 执行软删除
    // updateMany 将 deleteTime 置为当前时间，而不是真正删除记录
    const result = await this.prisma.department.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除部门失败');
    }

    return {
      code: 200,
      message: '部门删除成功',
      data: null,
    };
  }

  private buildDepartmentTree(departments: Department[]): DepartmentTreeItem[] {
    const map = new Map<number, DepartmentTreeItem>();
    const roots: DepartmentTreeItem[] = [];

    departments.forEach((item) => {
      map.set(item.id, { ...item });
    });

    departments.forEach((item) => {
      const node = map.get(item.id)!;
      const parent = map.get(item.parentId);
      if (parent) {
        parent.children = parent.children ?? [];
        parent.children.push(node);
      } else {
        roots.push(node);
      }
    });

    const sortTree = (nodes: DepartmentTreeItem[]) => {
      nodes.sort((a, b) => a.sort - b.sort || a.id - b.id);
      nodes.forEach((node) => {
        if (node.children?.length) {
          sortTree(node.children);
        }
      });
    };
    sortTree(roots);

    return roots;
  }

  private async assertCodeAvailable(code: string, excludeId?: number) {
    const existing = await this.prisma.department.findFirst({
      where: { code, deleteTime: null },
    });

    if (existing && existing.id !== excludeId) {
      throw new BadRequestException('部门编码已存在');
    }
  }
}
