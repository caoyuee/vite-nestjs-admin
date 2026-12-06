/**
 * 角色服务
 *
 * 【业务说明】
 * 角色相关的业务逻辑：
 * - 角色的增删改查
 * - 角色权限的分配
 * - 用户权限信息的获取
 *
 * 【权限模型说明】
 * 本系统采用 RBAC（基于角色的访问控制）模型：
 * - 用户 -> 角色 -> 权限
 * - 一个用户可以有多个角色
 * - 一个角色可以有多个权限
 * - 用户的权限 = 所有角色的权限并集
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 * - useMenus/useProTable/authButton 等 simple-array 列存为逗号分隔字符串，经 parseCsvArray/toCsvArray 双向转换
 */

import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import { ExcelService, ExcelColumn } from '../../common/services/excel.service';
import { Prisma } from '../../generated/prisma/client';
import { parseCsvArray, toCsvArray } from '../../utils/prisma-array.util';
import {
  DATA_SCOPE,
  DATA_SCOPE_LABELS,
} from '../../common/constants/data-scope.constants';
import dayjs from 'dayjs';
import { CreateRoleDto } from './dto/create-role.dto';
import { RoleListQueryDto } from './dto/role-list-query.dto';
import { RolePermissionDto } from './dto/role-permission.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
// 权限数据提取和合并工具函数
import { extractAndMergeAuthDataAdvanced } from '../../utils/menu-tree.util';

/**
 * 角色服务类
 */
@Injectable()
export class RoleService {
  /**
   * 构造函数 - 注入 PrismaService 与 ExcelService
   *
   * @param prisma - Prisma 数据库服务（全局模块提供）
   * @param excelService - Excel 服务（全局模块提供）
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly excelService: ExcelService,
    private readonly tokenStore: TokenStoreService,
  ) {}

  /**
   * 校验并组装数据范围字段
   *
   * 规则(与若依对齐):
   * - dataScope=2(自定义部门)时 customDept 必填非空
   * - customDept 中每个部门必须存在且未被软删除
   *
   * @param base 既有角色记录(编辑时传入,创建时传 null)
   * @param dto 含 dataScope/customDept 的提交数据
   * @returns 最终落库值
   */
  private async resolveDataScopeFields(
    base: { dataScope: number; customDept: string } | null,
    dto: { dataScope?: number; customDept?: number[] },
  ): Promise<{ dataScope: number; customDept: string }> {
    const dataScope = dto.dataScope ?? base?.dataScope ?? DATA_SCOPE.ALL;
    let deptIds: number[];
    if (dataScope !== DATA_SCOPE.CUSTOM) {
      deptIds = [];
    } else if (dto.customDept !== undefined) {
      deptIds = dto.customDept;
    } else if (base) {
      deptIds = parseCsvArray(base.customDept).map(Number);
    } else {
      deptIds = [];
    }

    if (dataScope === DATA_SCOPE.CUSTOM) {
      if (deptIds.length === 0) {
        throw new BadRequestException('自定义数据范围时必须选择部门');
      }
      const uniqueIds = Array.from(new Set(deptIds));
      const departments = await this.prisma.department.findMany({
        where: { id: { in: uniqueIds }, deleteTime: null },
        select: { id: true },
      });
      if (departments.length !== uniqueIds.length) {
        throw new BadRequestException('自定义部门中包含不存在或已删除的部门');
      }
    }

    return { dataScope, customDept: toCsvArray(deptIds) };
  }

  /**
   * 创建角色
   *
   * @param createRoleDto - 创建角色的数据
   * @returns 创建结果
   */
  async createRole(createRoleDto: CreateRoleDto) {
    // 写入时 simple-array 列转为逗号分隔字符串（空数组存 ''，读取时 parseCsvArray('') 得到 []）
    const useProTable = toCsvArray(createRoleDto.useProTable || []);
    const authButton = toCsvArray(createRoleDto.authButton || []);
    const useMenus = toCsvArray((createRoleDto.useMenus || []).map(String));
    // 校验并组装数据范围字段(默认 1=全部,存量行为不变)
    const scopeFields = await this.resolveDataScopeFields(null, createRoleDto);

    // 保存到数据库
    const result = await this.prisma.role.create({
      data: {
        sort: createRoleDto.sort ?? 0, // 排序序号
        role: createRoleDto.role, // 角色标识符（如 admin、editor）
        name: createRoleDto.name, // 角色名称（如 管理员、编辑员）
        description: createRoleDto.description, // 角色描述
        status: createRoleDto.status ?? true, // 状态
        useProTable, // 表格权限
        authButton, // 按钮权限
        useMenus, // 菜单权限
        dataScope: scopeFields.dataScope, // 数据范围
        customDept: scopeFields.customDept, // 自定义部门 CSV
      },
    });
    if (!result) {
      throw new BadRequestException('角色创建失败');
    }

    return {
      code: 201,
      message: '创建成功,请刷新页面',
      data: null,
    };
  }

  /**
   * 获取角色列表（分页）
   *
   * @param query - 查询参数
   * @returns 角色列表和总数
   */
  async getRoleList(query: RoleListQueryDto) {
    // 解构查询参数
    const { pageNum = 1, pageSize = 10, ...filters } = query;

    // 构建查询条件
    const where: Prisma.RoleWhereInput = { deleteTime: null };
    if (filters.role) where.role = filters.role;
    if (filters.name) where.name = filters.name;
    if (filters.status !== undefined) where.status = filters.status;

    // 查询角色列表和总数
    // findMany + count 替代 findAndCount
    // skip: 跳过的记录数，用于分页
    // take: 获取的记录数，即每页数量
    const list = await this.prisma.role.findMany({
      where,
      skip: (pageNum - 1) * pageSize, // 跳过前面的记录
      take: pageSize, // 取 pageSize 条记录
      orderBy: [{ sort: 'asc' }, { createTime: 'desc' }], // 排序：先按 sort 升序，再按创建时间降序
    });
    const total = await this.prisma.role.count({ where });

    return {
      code: 200,
      message: 'success',
      data: {
        // simple-array CSV 列对外统一还原为数组(编辑表单依赖数组提交)
        list: list.map((r) => ({
          ...r,
          useMenus: parseCsvArray(r.useMenus),
          useProTable: parseCsvArray(r.useProTable),
          authButton: parseCsvArray(r.authButton),
          customDept: parseCsvArray(r.customDept).map(Number),
        })),
        total,
        pageNum,
        pageSize,
      },
    };
  }

  /**
   * 导出角色列表(不分页,上限 10 万行)
   */
  async exportRoles(query: RoleListQueryDto) {
    const { pageNum: _pageNum, pageSize: _pageSize, ...filters } = query;
    const where: Prisma.RoleWhereInput = { deleteTime: null };
    if (filters.role) where.role = filters.role;
    if (filters.name) where.name = filters.name;
    if (filters.status !== undefined) where.status = filters.status;

    const rows = await this.prisma.role.findMany({
      where,
      orderBy: [{ sort: 'asc' }, { createTime: 'desc' }],
      take: 100000,
    });

    const columns: ExcelColumn<(typeof rows)[number]>[] = [
      { header: 'ID', key: 'id', width: 8 },
      { header: '角色标识', key: 'role', width: 16 },
      { header: '名称', key: 'name', width: 16 },
      { header: '描述', key: 'description', width: 24 },
      {
        header: '状态',
        key: 'status',
        width: 8,
        formatter: (r) => (r.status ? '启用' : '禁用'),
      },
      {
        header: '数据权限',
        key: 'dataScopeText',
        width: 18,
        formatter: (r) => {
          const label = DATA_SCOPE_LABELS[r.dataScope] ?? String(r.dataScope);
          // 自定义范围附上部门 ID,便于核对
          return r.dataScope === DATA_SCOPE.CUSTOM
            ? `${label}(${parseCsvArray(r.customDept).join(',')})`
            : label;
        },
      },
      {
        header: '创建时间',
        key: 'createTimeText',
        width: 20,
        formatter: (r) =>
          r.createTime ? dayjs(r.createTime).format('YYYY-MM-DD HH:mm:ss') : '',
      },
    ];
    const buffer = await this.excelService.exportToBuffer(
      columns,
      rows,
      '角色列表',
    );
    return { buffer, filename: `角色列表_${dayjs().format('YYYYMMDD')}.xlsx` };
  }

  /**
   * 更新角色信息
   *
   * @param id - 角色 ID
   * @param updateRoleDto - 角色更新数据
   * @returns 更新结果
   */
  async updateRole(id: string, updateRoleDto: UpdateRoleDto) {
    // 查询角色是否存在，避免静默更新不存在的数据
    const role = await this.prisma.role.findFirst({
      where: { id: Number(id), deleteTime: null },
    });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    // 仅更新前端提交的字段，避免覆盖未修改数据
    const updateData: Prisma.RoleUpdateManyMutationInput = {};
    if (updateRoleDto.sort !== undefined) updateData.sort = updateRoleDto.sort;
    if (updateRoleDto.role !== undefined) updateData.role = updateRoleDto.role;
    if (updateRoleDto.name !== undefined) updateData.name = updateRoleDto.name;
    if (updateRoleDto.description !== undefined)
      updateData.description = updateRoleDto.description;
    if (updateRoleDto.status !== undefined)
      updateData.status = updateRoleDto.status;
    if (updateRoleDto.useMenus !== undefined) {
      updateData.useMenus = toCsvArray(
        updateRoleDto.useMenus.map((menuId) => String(menuId)),
      );
    }
    if (updateRoleDto.authButton !== undefined)
      updateData.authButton = toCsvArray(updateRoleDto.authButton);
    if (updateRoleDto.useProTable !== undefined)
      updateData.useProTable = toCsvArray(updateRoleDto.useProTable);

    // 校验并组装数据范围字段(未传时回写原值,等价于不变更)
    const scopeFields = await this.resolveDataScopeFields(role, updateRoleDto);
    updateData.dataScope = scopeFields.dataScope;
    updateData.customDept = scopeFields.customDept;

    // 执行更新
    // updateMany 返回 { count }，count 表示受影响的行数
    const result = await this.prisma.role.updateMany({
      where: { id: Number(id), deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('角色更新失败');
    }
    // 角色变更影响权限缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 200,
      message: '角色更新成功',
      data: null,
    };
  }

  /**
   * 获取用户的角色权限信息
   *
   * @param userId - 用户ID
   * @returns 用户的权限信息
   *
   * 【业务流程】
   * 1. 根据用户ID查询用户信息
   * 2. 获取用户的角色ID列表
   * 3. 查询所有角色的详细信息
   * 4. 合并所有角色的权限
   * 5. 查询权限标识符
   *
   * 【类比前端】
   * 这个接口返回的数据用于前端权限控制：
   * - useMenus: 控制侧边栏菜单显示
   * - authButton: 控制按钮显示/隐藏
   * - useProTable: 控制表格列显示/隐藏
   */
  async getRoleInfo(userId: string) {
    // 查询用户信息
    const user = await this.prisma.user.findFirst({
      where: { id: Number(userId), deleteTime: null },
    });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    // 获取用户的角色 ID 列表（roles 列存逗号分隔字符串，解析为数组）
    const roleIds = parseCsvArray(user.roles);
    if (roleIds.length === 0) {
      // 用户没有角色，返回空权限
      return {
        code: 200,
        message: 'success',
        data: { useMenus: [], authButton: [], useProTable: [] },
      };
    }

    // 查询用户的所有角色
    const stringRoleIds = roleIds.map((id) => String(id));
    const roles = await this.prisma.role.findMany({
      where: { id: { in: stringRoleIds.map(Number) }, deleteTime: null },
    });

    if (!roles || roles.length === 0) {
      return {
        code: 200,
        message: 'success',
        data: { useMenus: [], authButton: [], useProTable: [] },
      };
    }

    // 提取并合并所有角色的权限数据
    // extractAndMergeAuthDataAdvanced 是一个工具函数
    // 它会合并多个角色的权限，并去重
    // 传入前把 CSV 字符串列还原为数组
    const { useMenus, authButtonIds, useProTableIds } =
      extractAndMergeAuthDataAdvanced(
        roles.map((r) => ({
          id: String(r.id),
          useProTable: parseCsvArray(r.useProTable),
          authButton: parseCsvArray(r.authButton),
          useMenus: parseCsvArray(r.useMenus),
        })),
      );

    // 根据 ID 查询按钮权限记录(含 menuId,用于按菜单 routeName 分组)
    const buttonIds = (authButtonIds || []).map(Number);
    const buttonAuthRows =
      buttonIds.length > 0
        ? await this.prisma.auth.findMany({
            where: { id: { in: buttonIds }, deleteTime: null },
          })
        : [];
    const authButtonPermissions = buttonAuthRows.map((item) => item.permission);

    // 按菜单 routeName(menu.name)分组:v-auth 按 routeName 取当前页面的按钮权限
    const buttonMenuIds = Array.from(
      new Set(
        buttonAuthRows
          .map((item) => item.menuId)
          .filter((id): id is number => typeof id === 'number'),
      ),
    );
    const buttonMenus =
      buttonMenuIds.length > 0
        ? await this.prisma.menu.findMany({
            where: { id: { in: buttonMenuIds }, deleteTime: null },
            select: { id: true, name: true },
          })
        : [];
    const menuNameMap = new Map(buttonMenus.map((m) => [m.id, m.name]));
    const authButtonList: Record<string, string[]> = {};
    for (const row of buttonAuthRows) {
      if (typeof row.menuId !== 'number') continue;
      const routeName = menuNameMap.get(row.menuId);
      if (!routeName) continue;
      (authButtonList[routeName] ??= []).push(row.permission);
    }

    // 根据 ID 查询表格权限的标识符
    const proTableIds = (useProTableIds || []).map(Number);
    const useProTablePermissions =
      proTableIds.length > 0
        ? (
            await this.prisma.auth.findMany({
              where: { id: { in: proTableIds }, deleteTime: null },
            })
          )?.map((item) => item.permission) || []
        : [];

    // 返回用户的权限信息
    return {
      code: 200,
      message: 'success',
      data: {
        useMenus, // 菜单 ID 列表
        authButton: authButtonPermissions, // 按钮权限标识符列表(扁平)
        authButtonList, // 按菜单 routeName 分组的按钮权限(v-auth 使用)
        useProTable: useProTablePermissions, // 表格权限标识符列表
      },
    };
  }

  /**
   * 删除角色（软删除）
   *
   * @param id - 角色ID
   * @returns 删除结果
   */
  async deleteRole(id: string) {
    // 查询角色是否存在
    const role = await this.prisma.role.findFirst({
      where: { id: Number(id), deleteTime: null },
    });
    if (!role) {
      throw new NotFoundException('该角色不存在');
    }

    // 执行软删除
    // updateMany 将 deleteTime 置为当前时间，而不是真正删除记录
    const result = await this.prisma.role.updateMany({
      where: { id: Number(id), deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('角色删除失败');
    }
    // 角色删除影响权限缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 200,
      message: '角色删除成功,请刷新页面',
      data: null,
    };
  }

  /**
   * 为角色授权
   *
   * @param rolePermissionDto - 授权数据
   * @returns 授权结果
   *
   * 【业务场景】
   * 管理员在角色管理页面为角色分配权限：
   * - 勾选可访问的菜单
   * - 勾选可使用的按钮
   * - 勾选可查看的表格列
   */
  async setRolePermission(rolePermissionDto: RolePermissionDto) {
    const { id, useMenus, useProTable, authButton } = rolePermissionDto;

    // 验证角色 ID
    if (!id) {
      throw new BadRequestException('角色ID不能为空');
    }

    // 查询角色是否存在
    const role = await this.prisma.role.findFirst({
      where: { id: Number(id), deleteTime: null },
    });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    // 构建更新数据（simple-array 列转为逗号分隔字符串）
    const updateData: Prisma.RoleUpdateManyMutationInput = {};
    if (useMenus !== undefined)
      updateData.useMenus = toCsvArray(useMenus.map((id) => String(id)));
    if (useProTable !== undefined)
      updateData.useProTable = toCsvArray(useProTable);
    if (authButton !== undefined)
      updateData.authButton = toCsvArray(authButton);

    // 执行更新
    // updateMany 返回 { count }，count 表示受影响的行数
    const result = await this.prisma.role.updateMany({
      where: { id: Number(id), deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('授权失败，未更新任何记录');
    }
    // 授权变更影响权限缓存,全量失效
    await this.tokenStore.invalidateAllCaches();

    return {
      code: 200,
      message: '授权成功',
      data: null,
    };
  }

  /**
   * 根据路径参数更新角色权限
   *
   * @param id - 角色 ID
   * @param rolePermissionDto - 权限数据
   * @returns 授权结果
   */
  async setRolePermissionById(
    id: string,
    rolePermissionDto: Omit<RolePermissionDto, 'id'>,
  ) {
    return this.setRolePermission({
      ...rolePermissionDto,
      id,
    });
  }
}
