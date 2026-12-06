/**
 * @file dict-type.service.ts
 * @description 字典类型服务 - 处理字典类型的 CRUD 与删除引用校验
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
import { CreateDictTypeDto } from './dto/create-dict-type.dto';
import { DictTypeListQueryDto } from './dto/dict-type-list-query.dto';
import { UpdateDictTypeDto } from './dto/update-dict-type.dto';

/**
 * 字典类型服务
 */
@Injectable()
export class DictTypeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenStore: TokenStoreService,
  ) {}

  /**
   * 分页查询字典类型列表
   */
  async getDictTypeList(query: DictTypeListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.DictTypeWhereInput = { deleteTime: null };

    if (filters.name) where.name = { contains: filters.name };
    if (filters.dictType) where.dictType = { contains: filters.dictType };
    if (filters.status !== undefined) where.status = filters.status;

    const [list, total] = await Promise.all([
      this.prisma.dictType.findMany({
        where,
        orderBy: { createTime: 'desc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.dictType.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 获取字典类型详情
   */
  async getDictTypeDetail(id: number) {
    const dictType = await this.prisma.dictType.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictType) {
      throw new NotFoundException('字典类型不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: dictType,
    };
  }

  /**
   * 创建字典类型
   */
  async createDictType(createDictTypeDto: CreateDictTypeDto) {
    await this.assertTypeAvailable(createDictTypeDto.dictType);

    await this.prisma.dictType.create({
      data: {
        name: createDictTypeDto.name,
        dictType: createDictTypeDto.dictType,
        status: createDictTypeDto.status ?? 1,
        remark: createDictTypeDto.remark ?? null,
      },
    });

    // 字典类型变更影响字典缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑字典类型
   *
   * 注意：dictType 编码创建后不允许修改（DictData 以字符串关联该编码，
   * 修改会产生孤儿数据），仅允许修改 name/status/remark。
   */
  async updateDictType(id: number, updateDictTypeDto: UpdateDictTypeDto) {
    const dictType = await this.prisma.dictType.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictType) {
      throw new NotFoundException('字典类型不存在');
    }

    if (
      updateDictTypeDto.dictType !== undefined &&
      updateDictTypeDto.dictType !== dictType.dictType
    ) {
      throw new BadRequestException('字典类型编码不允许修改');
    }

    const updateData: Prisma.DictTypeUpdateManyMutationInput = {};
    if (updateDictTypeDto.name !== undefined)
      updateData.name = updateDictTypeDto.name;
    if (updateDictTypeDto.status !== undefined)
      updateData.status = updateDictTypeDto.status;
    if (updateDictTypeDto.remark !== undefined)
      updateData.remark = updateDictTypeDto.remark || null;

    const result = await this.prisma.dictType.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新字典类型失败');
    }

    // 字典类型变更影响字典缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 200,
      message: '字典类型更新成功',
      data: null,
    };
  }

  /**
   * 删除字典类型（软删除）
   */
  async deleteDictType(id: number) {
    const dictType = await this.prisma.dictType.findFirst({
      where: { id, deleteTime: null },
    });

    if (!dictType) {
      throw new BadRequestException('该字典类型不存在');
    }

    // 校验该类型下是否存在未删除的数据
    const referencedData = await this.prisma.dictData.findFirst({
      where: { dictType: dictType.dictType, deleteTime: null },
    });
    if (referencedData) {
      throw new BadRequestException('该字典类型下存在数据，不能删除');
    }

    const result = await this.prisma.dictType.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除字典类型失败');
    }

    // 字典类型变更影响字典缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 200,
      message: '字典类型删除成功',
      data: null,
    };
  }

  /**
   * 校验字典类型编码唯一（含软删行，避免 P2002）
   */
  private async assertTypeAvailable(dictType: string) {
    const existing = await this.prisma.dictType.findFirst({
      where: { dictType },
    });

    if (existing) {
      throw new BadRequestException('字典类型编码已存在');
    }
  }
}
