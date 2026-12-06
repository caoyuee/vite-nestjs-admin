/**
 * 菜单服务
 *
 * 【服务的作用】
 * 服务负责处理具体的业务逻辑，如数据库操作、数据处理等
 * 控制器只负责接收请求和返回响应，业务逻辑都放在服务中
 *
 * 【类比前端】
 * - Service ≈ Vue 的 composables（组合式函数）
 * - 提供可以被多个组件复用的业务逻辑
 * - 通过依赖注入在其他地方使用
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 */

import {
  Injectable, // 标记这是一个可注入的服务
  NotFoundException, // 404 异常
  BadRequestException, // 400 异常
} from '@nestjs/common';
import { TokenStoreService } from '../../common/services/token-store.service';
import { PrismaService } from '../../common/services/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { CreateMenuDto } from './dto/create-menu.dto';
import { UpdateMenuDto } from './dto/update-menu.dto';
import { MenuListQueryDto } from './dto/menu-list-query.dto';
// 菜单树转换工具函数
import { convertToSortedTree, MenuTreeItem } from '../../utils/menu-tree.util';
import { parseCsvArray } from '../../utils/prisma-array.util';

/**
 * 菜单服务类
 *
 * @Injectable() 装饰器标记这是一个可注入的服务
 * 可以在其他类中通过构造函数注入使用
 */
@Injectable()
export class MenuService {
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
   * 创建菜单
   *
   * @param createMenuDto - 创建菜单的数据
   * @returns 创建结果
   *
   * 【业务流程】
   * 1. 组装菜单数据
   * 2. 插入到数据库
   * 3. 返回结果
   */
  async createMenu(createMenuDto: CreateMenuDto) {
    // 语义校验:页面类型必须有组件地址,分组(目录)无组件存空串
    const type = createMenuDto.type ?? 0;
    if (type === 1 && !createMenuDto.component) {
      throw new BadRequestException('页面类型必须填写组件地址');
    }

    // 保存到数据库
    // meta 为 JSON 字段，转为 Prisma.InputJsonValue
    const result = await this.prisma.menu.create({
      data: {
        index: createMenuDto.index ?? 0, // 排序序号，默认 0
        parentId: createMenuDto.parentId ?? 0, // 父级菜单 ID，0 表示顶级菜单
        path: createMenuDto.path, // 路由路径
        name: createMenuDto.name, // 路由名称
        nameZH: createMenuDto.meta?.title ?? '', // 中文名称，从 meta 中获取
        type: type, // 菜单类型
        component: createMenuDto.component ?? '', // 组件路径(分组为空串)
        redirect: createMenuDto.redirect ?? null, // 重定向地址
        meta: (createMenuDto.meta ??
          undefined) as unknown as Prisma.InputJsonValue, // 元数据
        status: createMenuDto.status ?? true, // 状态，默认启用
      },
    });

    // 检查是否保存成功
    if (!result) {
      throw new BadRequestException('菜单创建失败');
    }
    // 菜单变更影响权限缓存的 routeName 映射,全量失效
    await this.tokenStore.invalidateAllCaches();

    // 返回成功响应
    return {
      code: 201,
      message: '创建成功,请刷新页面',
      data: null,
    };
  }

  /**
   * 更新菜单
   *
   * @param updateMenuDto - 更新菜单的数据
   * @returns 更新结果
   *
   * 【业务流程】
   * 1. 根据ID查询菜单是否存在
   * 2. 组装更新字段
   * 3. 更新到数据库
   */
  async updateMenu(updateMenuDto: UpdateMenuDto) {
    // 查询菜单是否存在
    const menu = await this.prisma.menu.findFirst({
      where: { id: Number(updateMenuDto.id), deleteTime: null },
    });

    // 菜单不存在则抛出 404 异常
    if (!menu) {
      throw new NotFoundException('菜单不存在');
    }

    // 组装更新数据对象（只更新传入的字段，允许设置为空值）
    const updateData: Prisma.MenuUpdateInput = {};
    if (updateMenuDto.index !== undefined)
      updateData.index = updateMenuDto.index;
    if (updateMenuDto.parentId !== undefined)
      updateData.parentId = updateMenuDto.parentId;
    if (updateMenuDto.path !== undefined) updateData.path = updateMenuDto.path;
    if (updateMenuDto.name !== undefined) updateData.name = updateMenuDto.name;
    if (updateMenuDto.type !== undefined) updateData.type = updateMenuDto.type;
    if (updateMenuDto.component !== undefined)
      updateData.component = updateMenuDto.component;
    if (updateMenuDto.redirect !== undefined)
      updateData.redirect = updateMenuDto.redirect;
    if (updateMenuDto.status !== undefined)
      updateData.status = updateMenuDto.status;

    // 语义校验:更新后为页面类型(type=1)时组件地址不能为空
    const finalType = updateMenuDto.type ?? menu.type;
    const finalComponent =
      updateMenuDto.component !== undefined
        ? updateMenuDto.component
        : menu.component;
    if (finalType === 1 && !finalComponent) {
      throw new BadRequestException('页面类型必须填写组件地址');
    }

    // 特殊处理 meta 字段：合并原有 meta 和新的 meta
    if (updateMenuDto.meta !== undefined) {
      // 读取现有 meta（JsonValue），仅对象类型可展开合并
      const existingMeta =
        menu.meta && typeof menu.meta === 'object' && !Array.isArray(menu.meta)
          ? menu.meta
          : {};
      const mergedMeta = { ...existingMeta, ...updateMenuDto.meta };
      updateData.meta = mergedMeta;
      // 如果更新了标题，同步更新 nameZH
      if (updateMenuDto.meta.title !== undefined) {
        updateData.nameZH = updateMenuDto.meta.title;
      }
    }

    // 执行更新（where 使用唯一主键 id）
    const result = await this.prisma.menu.update({
      where: { id: Number(updateMenuDto.id) },
      data: updateData,
    });
    if (!result) {
      throw new BadRequestException('菜单编辑失败');
    }

    // 菜单变更影响权限缓存与菜单树缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 201,
      message: '编辑成功,请刷新页面',
      data: null,
    };
  }

  /**
   * 删除菜单（软删除）
   *
   * @param id - 菜单ID
   * @returns 删除结果
   *
   * 【软删除说明】
   * 软删除不会真正从数据库删除记录
   * 而是设置 deleteTime 字段为当前时间
   * 查询时会过滤掉已软删除的记录
   */
  async deleteMenu(id: string) {
    // 查询菜单是否存在
    const menu = await this.prisma.menu.findFirst({
      where: { id: Number(id), deleteTime: null },
    });
    if (!menu) {
      throw new NotFoundException('该菜单不存在');
    }

    // 执行软删除
    // updateMany 将 deleteTime 置为当前时间，而不是真正删除记录
    const result = await this.prisma.menu.updateMany({
      where: { id: Number(id), deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('菜单删除失败');
    }

    // 菜单变更影响权限缓存与菜单树缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 200,
      message: '删除成功,请刷新页面',
      data: null,
    };
  }

  /**
   * 根据菜单ID列表获取菜单树
   *
   * @param menuIds - 菜单ID列表
   * @returns 菜单树形结构
   *
   * 【业务场景】
   * 用户登录后，根据其角色获取可访问的菜单
   * 返回树形结构，前端直接用于渲染侧边栏
   */
  async getMenuList(
    menuIds: (string | number)[],
  ): Promise<{ code: number; message: string; data: MenuTreeItem[] }> {
    // 入参为空时直接返回，避免 Prisma `in: []` 抛错
    if (!menuIds || menuIds.length === 0) {
      return {
        code: 200,
        message: 'success',
        data: [],
      };
    }

    // 将 ID 转换为字符串并去重
    const stringIds = [...new Set(menuIds.map((id) => String(id)))].filter(
      (id) => id !== '',
    );
    if (stringIds.length === 0) {
      return {
        code: 200,
        message: 'success',
        data: [],
      };
    }

    // 根据菜单 ID 列表查询菜单
    // id: { in: [...] } 相当于 SQL 的 IN 语句
    const result = await this.prisma.menu.findMany({
      where: { id: { in: stringIds.map(Number) }, deleteTime: null },
    });

    // 如果没有菜单，返回空数组
    if (!result || result.length === 0) {
      return {
        code: 200,
        message: 'success',
        data: [],
      };
    }

    // 将扁平的菜单列表转换为树形结构
    const serializationResult = convertToSortedTree(result);
    return {
      code: 200,
      message: 'success',
      data: serializationResult,
    };
  }

  /**
   * 获取当前用户可访问菜单
   *
   * @param roleIds - 当前用户的角色 ID 列表（来自 JWT）
   * @returns 菜单树形结构
   *
   * 【业务流程】
   * 1. 根据角色 ID 查询角色详情
   * 2. 从所有角色中提取菜单 ID（roles.useMenus 存逗号分隔字符串，解析为数组）
   * 3. 去重后查询菜单并返回树形结构
   */
  async getCurrentUserMenus(roleIds: Array<string | number>) {
    const ids = roleIds.map((id) => Number(id)).filter((n) => !Number.isNaN(n));
    if (ids.length === 0) {
      return { code: 200, message: '未获取到菜单', data: [] };
    }

    // 菜单树按角色集合缓存(菜单变更时全量失效,TTL 兜底)
    const cacheKey = `menu_tree_${[...new Set(ids)].sort((a, b) => a - b).join('-')}`;
    const cached = await this.tokenStore.getDataScopeCache(cacheKey);
    if (cached) {
      return cached as { code: number; message: string; data: unknown[] };
    }

    // 查询角色详情
    const roleList = await this.prisma.role.findMany({
      where: { id: { in: ids }, deleteTime: null },
    });

    // 如果没有角色，返回空菜单
    if (!roleList || roleList.length === 0) {
      return { code: 200, message: '未获取到菜单', data: [] };
    }

    // 从所有角色中提取菜单 ID，并去重
    // useMenus 列存逗号分隔字符串，解析为数组
    const menuIds: (string | number)[] = roleList.flatMap((role) =>
      parseCsvArray(role.useMenus),
    );

    // 返回菜单树形结构并写入缓存
    const result = await this.getMenuList([...new Set(menuIds)]);
    await this.tokenStore.setDataScopeCache(cacheKey, result);
    return result;
  }

  /**
   * 获取所有菜单（用于管理后台）
   *
   * @param query - 查询参数（分页、筛选）
   * @returns 菜单树形结构（分页）
   *
   * 【业务场景】
   * 管理后台的菜单管理页面，展示所有菜单
   * 支持分页和筛选
   */
  async getAllMenus(query: MenuListQueryDto) {
    const { pageNum = 1, pageSize } = query;

    // 查询所有菜单
    const result = await this.prisma.menu.findMany({
      where: { deleteTime: null },
    });

    // 如果没有菜单，返回空数据
    if (!result || result.length === 0) {
      return {
        code: 200,
        message: 'success',
        data: { list: [], total: 0 },
      };
    }

    // 转换为树形结构
    const serializationResult = convertToSortedTree(result);

    // 树形结构的顶级节点数量作为总数
    const total = serializationResult.length;

    // 分页处理
    let list: MenuTreeItem[];
    if (pageSize) {
      // 如果有 pageSize，进行分页
      // 注意：这里是对树形结构的顶级节点分页
      const tempArray = [...serializationResult];
      list = tempArray.splice((pageNum - 1) * pageSize, pageSize);
    } else {
      // 没有 pageSize，返回全部
      list = serializationResult;
    }

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize: pageSize ?? total },
    };
  }
}
