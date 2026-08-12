/**
 * @file dictionary.service.ts
 * @description 字典服务 - 处理字典管理的业务逻辑
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 */

import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { CreateDictionaryDto } from './dto/create-dictionary.dto';
import { UpdateDictionaryDto } from './dto/update-dictionary.dto';
import { DictionaryListQueryDto } from './dto/dictionary-list-query.dto';

/**
 * 字典服务
 *
 * @class DictionaryService
 *
 * @description
 * 处理字典管理相关的所有业务逻辑：
 * - 获取字典列表
 * - 按类型获取字典选项
 * - 创建字典项
 * - 更新字典项
 * - 删除字典项（软删除）
 */
@Injectable()
export class DictionaryService {
  /**
   * 构造函数 - 注入 PrismaService
   *
   * @param prisma - Prisma 数据库服务（全局模块提供）
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 获取字典列表
   *
   * @description
   * 分页查询字典列表
   * 支持按字典类型、字典名称筛选
   *
   * @param query - 查询参数
   * @returns 字典列表响应
   */
  async getDictionaryList(query: DictionaryListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;

    const where: Prisma.DictionaryWhereInput = { deleteTime: null };

    // 字典类型筛选（模糊匹配）
    if (filters.dictType) {
      where.dictType = { contains: filters.dictType };
    }

    // 字典名称筛选（模糊匹配）
    if (filters.name) {
      where.name = { contains: filters.name };
    }

    // findMany + count 替代 findAndCount
    const [list, total] = await Promise.all([
      this.prisma.dictionary.findMany({
        where,
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
        orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
      }),
      this.prisma.dictionary.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 按字典类型获取字典选项
   *
   * @description
   * 根据字典类型获取该类型下的所有字典选项
   * 用于前端下拉框、状态标签等场景
   *
   * @param dictType - 字典类型
   * @returns 字典选项列表响应
   */
  async getDictionaryByType(dictType: string) {
    const list = await this.prisma.dictionary.findMany({
      where: { dictType, deleteTime: null },
      orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
    });

    return {
      code: 200,
      message: 'success',
      data: list,
    };
  }

  /**
   * 创建字典项
   *
   * @description
   * 创建新的字典项
   *
   * @param createDictionaryDto - 字典创建参数
   * @returns 创建结果响应
   * @throws {BadRequestException} 创建失败
   */
  async createDictionary(createDictionaryDto: CreateDictionaryDto) {
    const result = await this.prisma.dictionary.create({
      data: {
        name: createDictionaryDto.name,
        dictType: createDictionaryDto.dictType,
        label: createDictionaryDto.label,
        value: createDictionaryDto.value,
        tag: createDictionaryDto.tag,
        sort: createDictionaryDto.sort ?? 0,
      },
    });
    if (!result) {
      throw new BadRequestException('创建字典失败');
    }

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 更新字典项
   *
   * @description
   * 更新字典项的部分信息
   * 只更新 DTO 中提供的字段
   *
   * @param updateDictionaryDto - 字典更新参数
   * @returns 更新结果响应
   * @throws {NotFoundException} 字典不存在
   * @throws {BadRequestException} 更新失败
   */
  async updateDictionary(updateDictionaryDto: UpdateDictionaryDto) {
    // 先查询字典是否存在
    const dictionaryToUpdate = await this.prisma.dictionary.findFirst({
      where: { id: updateDictionaryDto.id, deleteTime: null },
    });

    if (!dictionaryToUpdate) {
      throw new NotFoundException('字典不存在');
    }

    // 构建更新数据对象
    const updateData: Prisma.DictionaryUpdateManyMutationInput = {};
    if (updateDictionaryDto.name !== undefined) {
      updateData.name = updateDictionaryDto.name;
    }
    if (updateDictionaryDto.dictType !== undefined) {
      updateData.dictType = updateDictionaryDto.dictType;
    }
    if (updateDictionaryDto.label !== undefined) {
      updateData.label = updateDictionaryDto.label;
    }
    if (updateDictionaryDto.value !== undefined) {
      updateData.value = updateDictionaryDto.value;
    }
    if (updateDictionaryDto.tag !== undefined) {
      updateData.tag = updateDictionaryDto.tag;
    }
    if (updateDictionaryDto.sort !== undefined) {
      updateData.sort = updateDictionaryDto.sort;
    }

    // updateMany 替代 update，并检查 count
    const result = await this.prisma.dictionary.updateMany({
      where: { id: updateDictionaryDto.id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新字典失败');
    }

    return {
      code: 200,
      message: '字典更新成功',
      data: null,
    };
  }

  /**
   * 删除字典项
   *
   * @description
   * 软删除字典项（不会真正删除记录）
   * 软删除会将 deleteTime 字段设置为当前时间
   *
   * @param id - 字典 ID
   * @returns 删除结果响应
   * @throws {BadRequestException} 字典不存在或删除失败
   */
  async deleteDictionary(id: number) {
    // 检查字典是否存在
    const dictionary = await this.prisma.dictionary.findFirst({
      where: { id, deleteTime: null },
    });
    if (!dictionary) {
      throw new BadRequestException('该字典不存在');
    }

    // updateMany 将 deleteTime 置为当前时间，而不是真正删除记录
    const result = await this.prisma.dictionary.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除字典失败');
    }

    return {
      code: 200,
      message: '字典删除成功',
      data: null,
    };
  }
}
