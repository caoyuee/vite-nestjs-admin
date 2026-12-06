/**
 * @file dict-data.service.ts
 * @description 字典数据服务 - 处理字典数据的 CRUD 与按类型读取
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
import { TokenStoreService } from '../../common/services/token-store.service';
import { Prisma } from '../../generated/prisma/client';
import { CreateDictDataDto } from './dto/create-dict-data.dto';
import { DictDataListQueryDto } from './dto/dict-data-list-query.dto';
import { UpdateDictDataDto } from './dto/update-dict-data.dto';

/**
 * 字典数据服务
 */
@Injectable()
export class DictDataService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenStore: TokenStoreService,
  ) {}

  /**
   * 分页查询字典数据（按字典类型必填筛选）
   */
  async getDictDataList(query: DictDataListQueryDto) {
    const { dictType, pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.DictDataWhereInput = {
      dictType,
      deleteTime: null,
    };

    if (filters.label) where.label = { contains: filters.label };
    if (filters.value) where.value = { contains: filters.value };
    if (filters.status !== undefined) where.status = filters.status;

    const [list, total] = await Promise.all([
      this.prisma.dictData.findMany({
        where,
        orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.dictData.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 获取字典数据详情
   */
  async getDictDataDetail(id: number) {
    const dictData = await this.prisma.dictData.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictData) {
      throw new NotFoundException('字典数据不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: dictData,
    };
  }

  /**
   * 创建字典数据
   */
  async createDictData(createDictDataDto: CreateDictDataDto) {
    await this.prisma.dictData.create({
      data: {
        dictType: createDictDataDto.dictType,
        label: createDictDataDto.label,
        value: createDictDataDto.value,
        tag: createDictDataDto.tag ?? 'info',
        sort: createDictDataDto.sort ?? 0,
        status: createDictDataDto.status ?? 1,
      },
    });

    // 字典变更影响字典缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑字典数据
   */
  async updateDictData(id: number, updateDictDataDto: UpdateDictDataDto) {
    const dictData = await this.prisma.dictData.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictData) {
      throw new NotFoundException('字典数据不存在');
    }

    const updateData: Prisma.DictDataUpdateManyMutationInput = {};
    if (updateDictDataDto.dictType !== undefined)
      updateData.dictType = updateDictDataDto.dictType;
    if (updateDictDataDto.label !== undefined)
      updateData.label = updateDictDataDto.label;
    if (updateDictDataDto.value !== undefined)
      updateData.value = updateDictDataDto.value;
    if (updateDictDataDto.tag !== undefined)
      updateData.tag = updateDictDataDto.tag;
    if (updateDictDataDto.sort !== undefined)
      updateData.sort = updateDictDataDto.sort;
    if (updateDictDataDto.status !== undefined)
      updateData.status = updateDictDataDto.status;

    const result = await this.prisma.dictData.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新字典数据失败');
    }

    // 字典变更影响字典缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 200,
      message: '字典数据更新成功',
      data: null,
    };
  }

  /**
   * 删除字典数据（软删除）
   */
  async deleteDictData(id: number) {
    const dictData = await this.prisma.dictData.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictData) {
      throw new BadRequestException('该字典数据不存在');
    }

    const result = await this.prisma.dictData.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除字典数据失败');
    }

    // 字典变更影响字典缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 200,
      message: '字典数据删除成功',
      data: null,
    };
  }

  /**
   * 按字典类型读取启用状态的键值对（供下拉/标签）
   */
  async getDictDataByType(dictType: string) {
    // 字典数据按类型缓存(字典变更时全量失效,TTL 兜底)
    const cacheKey = `dict_cache_${dictType}`;
    const cached = await this.tokenStore.getDataScopeCache(cacheKey);
    if (cached) {
      return cached as { code: number; message: string; data: unknown[] };
    }

    const list = await this.prisma.dictData.findMany({
      where: { dictType, status: 1, deleteTime: null },
      orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
    });

    const result = {
      code: 200,
      message: 'success',
      data: list,
    };
    await this.tokenStore.setDataScopeCache(cacheKey, result);
    return result;
  }
}
