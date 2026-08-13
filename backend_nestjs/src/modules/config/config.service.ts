/**
 * @file config.service.ts
 * @description 系统参数服务 - 处理系统级键值配置的 CRUD 与读取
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
import { CreateConfigDto } from './dto/create-config.dto';
import { ConfigListQueryDto } from './dto/config-list-query.dto';
import { UpdateConfigDto } from './dto/update-config.dto';

/** 允许的配置类型 */
const CONFIG_TYPES = ['string', 'number', 'boolean', 'json'] as const;

/**
 * 系统参数服务
 */
@Injectable()
export class SystemConfigService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 管理端分页查询配置列表
   */
  async getConfigList(query: ConfigListQueryDto) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.ConfigWhereInput = { deleteTime: null };

    if (filters.name) where.name = { contains: filters.name };
    if (filters.configKey) where.configKey = { contains: filters.configKey };
    if (filters.configType) where.configType = filters.configType;
    if (filters.status !== undefined) where.status = filters.status;

    const [list, total] = await Promise.all([
      this.prisma.config.findMany({
        where,
        orderBy: { createTime: 'desc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.config.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 获取配置详情
   */
  async getConfigDetail(id: number) {
    const config = await this.prisma.config.findFirst({
      where: { id, deleteTime: null },
    });

    if (!config) {
      throw new NotFoundException('配置不存在');
    }

    return {
      code: 200,
      message: 'success',
      data: config,
    };
  }

  /**
   * 创建配置
   */
  async createConfig(createConfigDto: CreateConfigDto) {
    await this.assertKeyAvailable(createConfigDto.configKey);
    this.assertValueMatchesType(
      createConfigDto.configValue,
      createConfigDto.configType ?? 'string',
    );

    await this.prisma.config.create({
      data: {
        name: createConfigDto.name,
        configKey: createConfigDto.configKey,
        configValue: createConfigDto.configValue,
        configType: createConfigDto.configType ?? 'string',
        isBuiltin: createConfigDto.isBuiltin ?? false,
        status: createConfigDto.status ?? 1,
        remark: createConfigDto.remark ?? null,
      },
    });

    return {
      code: 201,
      message: '创建成功',
      data: null,
    };
  }

  /**
   * 编辑配置
   */
  async updateConfig(id: number, updateConfigDto: UpdateConfigDto) {
    const config = await this.prisma.config.findFirst({
      where: { id, deleteTime: null },
    });

    if (!config) {
      throw new NotFoundException('配置不存在');
    }

    // 内置项不允许修改配置键与内置标记
    if (config.isBuiltin) {
      if (
        updateConfigDto.configKey !== undefined &&
        updateConfigDto.configKey !== config.configKey
      ) {
        throw new BadRequestException('内置参数不允许修改配置键');
      }
      if (
        updateConfigDto.isBuiltin !== undefined &&
        updateConfigDto.isBuiltin !== config.isBuiltin
      ) {
        throw new BadRequestException('内置参数不允许修改内置标记');
      }
    }

    if (
      updateConfigDto.configKey !== undefined &&
      updateConfigDto.configKey !== config.configKey
    ) {
      await this.assertKeyAvailable(updateConfigDto.configKey, id);
    }

    // 若更新了值或类型，用生效类型校验值匹配（有效类型优先取本次传入，否则用原类型）
    const effectiveType = updateConfigDto.configType ?? config.configType;
    if (
      updateConfigDto.configValue !== undefined ||
      updateConfigDto.configType !== undefined
    ) {
      this.assertValueMatchesType(
        updateConfigDto.configValue ?? config.configValue,
        effectiveType,
      );
    }

    const updateData: Prisma.ConfigUpdateManyMutationInput = {};
    if (updateConfigDto.name !== undefined)
      updateData.name = updateConfigDto.name;
    if (updateConfigDto.configKey !== undefined)
      updateData.configKey = updateConfigDto.configKey;
    if (updateConfigDto.configValue !== undefined)
      updateData.configValue = updateConfigDto.configValue;
    if (updateConfigDto.configType !== undefined)
      updateData.configType = updateConfigDto.configType;
    if (updateConfigDto.isBuiltin !== undefined)
      updateData.isBuiltin = updateConfigDto.isBuiltin;
    if (updateConfigDto.status !== undefined)
      updateData.status = updateConfigDto.status;
    if (updateConfigDto.remark !== undefined)
      updateData.remark = updateConfigDto.remark || null;

    const result = await this.prisma.config.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新配置失败');
    }

    return {
      code: 200,
      message: '配置更新成功',
      data: null,
    };
  }

  /**
   * 删除配置（软删除）
   */
  async deleteConfig(id: number) {
    const config = await this.prisma.config.findFirst({
      where: { id, deleteTime: null },
    });

    if (!config) {
      throw new BadRequestException('该配置不存在');
    }

    if (config.isBuiltin) {
      throw new BadRequestException('内置参数不可删除');
    }

    const result = await this.prisma.config.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除配置失败');
    }

    return {
      code: 200,
      message: '配置删除成功',
      data: null,
    };
  }

  /**
   * 按配置键读取配置值（供业务代码使用）
   *
   * 仅返回启用（status=1）且未删除的配置；禁用/删除/不存在返回 null。
   * 返回值按 configType 解析：string/number/boolean/json。
   * json 类型解析失败（历史脏数据）时防御性返回 null，不向上抛异常。
   */
  async getValue(
    configKey: string,
  ): Promise<string | number | boolean | object | null> {
    const config = await this.prisma.config.findFirst({
      where: { configKey, status: 1, deleteTime: null },
    });

    if (!config) {
      return null;
    }

    return this.parseValue(config.configValue, config.configType);
  }

  /**
   * 校验配置值是否匹配类型
   */
  private assertValueMatchesType(value: string, type: string) {
    if (!CONFIG_TYPES.includes(type as (typeof CONFIG_TYPES)[number])) {
      throw new BadRequestException('不支持的配置类型');
    }

    if (type === 'number' && Number.isNaN(Number(value))) {
      throw new BadRequestException('配置值必须是数字');
    }

    if (type === 'boolean' && !['true', 'false', '1', '0'].includes(value)) {
      throw new BadRequestException('配置值必须是 true/false 或 1/0');
    }

    if (type === 'json') {
      try {
        JSON.parse(value);
      } catch {
        throw new BadRequestException('配置值必须是合法的 JSON');
      }
    }
  }

  /**
   * 按类型解析配置值
   *
   * json 类型在解析失败时防御性返回 null，避免历史脏数据导致读取抛异常
   */
  private parseValue(
    value: string,
    type: string,
  ): string | number | boolean | object | null {
    switch (type) {
      case 'number':
        return Number(value);
      case 'boolean':
        return value === 'true' || value === '1';
      case 'json':
        try {
          return JSON.parse(value) as object;
        } catch {
          return null;
        }
      default:
        return value;
    }
  }

  /**
   * 校验配置键唯一（含软删除行，避免 P2002 冲突）
   */
  private async assertKeyAvailable(configKey: string, excludeId?: number) {
    const existing = await this.prisma.config.findFirst({
      where: { configKey },
    });

    if (existing && existing.id !== excludeId) {
      throw new BadRequestException('配置键已存在');
    }
  }
}
