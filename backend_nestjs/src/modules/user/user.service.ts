/**
 * @file user.service.ts
 * @description 用户服务 - 处理用户管理的业务逻辑
 *
 * Service 职责说明：
 * - 用户 CRUD 业务逻辑
 * - 密码加密处理
 * - 数据验证和异常处理
 *
 * 类比前端：
 * - 类似于 Pinia Store 的 actions
 * - 类似于 API 请求封装层
 * - 类似于业务逻辑处理函数
 *
 * Prisma 访问说明：
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 * - roles 等 simple-array 列存为逗号分隔字符串，经 parseCsvArray/toCsvArray 双向转换
 */

import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

import { PrismaService } from '../../common/services/prisma.service';
import { DataScopeService } from '../../common/services/data-scope.service';
import { ExcelService, ExcelColumn } from '../../common/services/excel.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import { validatePasswordComplexity } from '../../utils/password.util';
import ExcelJS from 'exceljs';
import dayjs from 'dayjs';
import { Prisma, User } from '../../generated/prisma/client';
import { parseCsvArray, toCsvArray } from '../../utils/prisma-array.util';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserListQueryDto } from './dto/user-list-query.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

/**
 * 用户服务
 *
 * @class UserService
 *
 * @description
 * 处理用户管理相关的所有业务逻辑：
 * - 获取用户信息
 * - 创建用户（注册）
 * - 更新用户信息
 * - 删除用户（软删除）
 * - 查询用户列表
 * - 重置密码
 */
@Injectable() // 标记为可注入的服务
export class UserService {
  /**
   * 构造函数 - 依赖注入
   *
   * @param {PrismaService} prisma - Prisma 数据库服务（全局模块提供）
   * @param {DataScopeService} dataScopeService - 数据权限服务(全局模块提供)
   * @param {ExcelService} excelService - Excel 服务(全局模块提供)
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScopeService: DataScopeService,
    private readonly excelService: ExcelService,
    private readonly tokenStoreService: TokenStoreService,
  ) {}

  /** 导出上限(防御性,防止无界查询) */
  private static readonly EXPORT_MAX_ROWS = 100000;

  /** 导入默认密码(模板中初始密码为空时使用,须满足复杂度:字母+数字) */
  private static readonly IMPORT_DEFAULT_PASSWORD = 'Abc123456';

  /**
   * 构建用户列表查询条件(列表与导出共用,含数据权限过滤)
   */
  private async buildUserListWhere(
    query: UserListQueryDto,
    userId: string,
  ): Promise<Prisma.UserWhereInput> {
    const { ...filters } = query;

    const where: Prisma.UserWhereInput = { deleteTime: null };
    if (filters.username) where.username = filters.username;
    if (filters.name) where.name = filters.name;
    if (filters.email) where.email = filters.email;
    if (filters.phone) where.phone = filters.phone;
    if (filters.status !== undefined) where.status = filters.status;
    if (filters.departmentId !== undefined)
      where.departmentId = filters.departmentId;

    // 数据权限:按当前用户的数据范围过滤可见用户(设计见 docs/superpowers/specs/2026-12-05-data-scope-design.md)
    const scope = await this.dataScopeService.resolveScope(userId);
    Object.assign(where, this.dataScopeService.buildUserWhere(scope));
    return where;
  }

  /**
   * 校验部门存在
   *
   * @description
   * 用户创建和编辑时使用同一套部门校验逻辑，避免绑定到不存在的组织节点。
   */
  private async ensureDepartmentExists(departmentId: number) {
    const department = await this.prisma.department.findFirst({
      where: { id: departmentId, deleteTime: null },
    });

    if (!department) {
      throw new BadRequestException('所属部门不存在');
    }

    return department;
  }

  /**
   * 校验岗位存在
   */
  private async ensurePostExists(postId: number) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deleteTime: null },
    });

    if (!post) {
      throw new BadRequestException('岗位不存在');
    }

    return post;
  }

  /**
   * 为用户列表补充部门名称与岗位名称
   */
  private async appendDepartmentNames(users: User[]) {
    const departmentIds = Array.from(
      new Set(
        users
          .map((user) => user.departmentId)
          .filter((id): id is number => typeof id === 'number'),
      ),
    );

    const postIds = Array.from(
      new Set(
        users
          .map((user) => user.postId)
          .filter((id): id is number => typeof id === 'number'),
      ),
    );

    const departments =
      departmentIds.length > 0
        ? await this.prisma.department.findMany({
            where: { id: { in: departmentIds }, deleteTime: null },
          })
        : [];
    const posts =
      postIds.length > 0
        ? await this.prisma.post.findMany({
            where: { id: { in: postIds }, deleteTime: null },
          })
        : [];
    const departmentNameMap = new Map(
      departments.map((department) => [department.id, department.name]),
    );
    const postNameMap = new Map(posts.map((post) => [post.id, post.name]));

    return users.map((user) => {
      const { password: _password, ...userWithoutPassword } = user;
      return {
        ...userWithoutPassword,
        // roles 列存逗号分隔字符串，对外 API 需还原为数组
        roles: parseCsvArray(user.roles),
        departmentName:
          user.departmentId !== null && user.departmentId !== undefined
            ? (departmentNameMap.get(user.departmentId) ?? '未分配')
            : '未分配',
        postName:
          user.postId !== null && user.postId !== undefined
            ? (postNameMap.get(user.postId) ?? '未分配')
            : '未分配',
      };
    });
  }

  /**
   * 获取用户信息
   *
   * @description
   * 根据用户 ID 查询用户详细信息
   * 返回的用户信息不包含密码字段
   *
   * @param {string} userId - 用户 ID
   * @returns 用户信息响应
   * @throws {NotFoundException} 用户不存在
   */
  async getUserInfo(userId: string) {
    // 使用 findFirst 查询单个用户
    // where 条件指定查询条件，deleteTime: null 过滤已软删除用户
    const user = await this.prisma.user.findFirst({
      where: { id: Number(userId), deleteTime: null },
    });

    // 如果用户不存在，抛出 404 异常
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    // 查询岗位名称（若有）
    let postName = '未分配';
    if (user.postId !== null && user.postId !== undefined) {
      const post = await this.prisma.post.findFirst({
        where: { id: user.postId, deleteTime: null },
      });
      postName = post?.name ?? '未分配';
    }

    // 解构赋值，排除密码字段
    // _password 使用下划线前缀表示未使用的变量
    const { password: _password, ...userInfo } = user;

    return {
      code: 200,
      message: 'success',
      data: {
        ...userInfo,
        // roles 列存逗号分隔字符串，对外 API 需还原为数组
        roles: parseCsvArray(user.roles),
        postName,
      },
    };
  }

  /**
   * 创建新用户
   *
   * @description
   * 创建新用户的流程：
   * 1. 检查用户名是否已存在
   * 2. 创建用户数据
   * 3. 加密密码
   * 4. 保存到数据库
   *
   * @param {CreateUserDto} createUserDto - 用户创建参数
   * @returns 创建结果响应
   * @throws {BadRequestException} 用户已存在或创建失败
   */
  async createUser(createUserDto: CreateUserDto) {
    // 步骤 1：检查用户名是否已存在
    const existingUser = await this.prisma.user.findFirst({
      where: { username: createUserDto.username, deleteTime: null },
    });

    if (existingUser) {
      throw new BadRequestException('用户已存在，请直接登录');
    }

    await this.ensureDepartmentExists(createUserDto.departmentId);

    if (createUserDto.postId !== undefined) {
      await this.ensurePostExists(createUserDto.postId);
    }
    // 步骤 2：密码复杂度校验(≥6 位且必须包含字母和数字)
    const pwdCheck = validatePasswordComplexity(createUserDto.password);
    if (!pwdCheck.valid) {
      throw new BadRequestException(pwdCheck.message);
    }

    // 步骤 3：加密密码
    // bcrypt 是一个密码加密库
    // hashSync(明文密码, 盐轮数) 返回加密后的密码
    const saltRounds = process.env.BCRYPT_SALT
      ? parseInt(process.env.BCRYPT_SALT)
      : 10;
    const password = bcrypt.hashSync(createUserDto.password, saltRounds);

    // 步骤 3：保存到数据库
    // create({ data }) 插入新记录，createTime/updateTime 自动生成
    const result = await this.prisma.user.create({
      data: {
        name: createUserDto.name,
        username: createUserDto.username,
        departmentId: createUserDto.departmentId,
        status: createUserDto.status ?? true, // ?? 表示如果为 null/undefined 则使用默认值
        email: createUserDto.email ?? null,
        phone: createUserDto.phone ?? null,
        avatar: createUserDto.avatar ?? null,
        postId: createUserDto.postId ?? null,
        password,
        // roles 列存逗号分隔字符串，空时存 ''，读取时 parseCsvArray('') 得到 []
        roles:
          createUserDto.roles && createUserDto.roles.length > 0
            ? toCsvArray(createUserDto.roles)
            : '',
      },
    });
    if (!result) {
      throw new BadRequestException('创建用户失败');
    }

    return {
      code: 201,
      message: '创建成功,请登陆',
      data: null,
    };
  }

  /**
   * 更新用户信息
   *
   * @description
   * 更新用户的部分信息
   * 只更新 DTO 中提供的字段
   *
   * @param {UpdateUserDto} updateUserDto - 用户更新参数
   * @returns 更新结果响应
   * @throws {NotFoundException} 用户不存在
   * @throws {BadRequestException} 更新失败
   */
  async updateUser(updateUserDto: UpdateUserDto) {
    const userId = Number(updateUserDto.id);

    // 先查询用户是否存在
    const userToUpdate = await this.prisma.user.findFirst({
      where: { id: userId, deleteTime: null },
    });

    if (!userToUpdate) {
      throw new NotFoundException('用户不存在');
    }

    // 构建更新数据对象
    // 只包含需要更新的字段
    const updateData: Prisma.UserUpdateManyMutationInput = {};
    if (updateUserDto.name !== undefined) updateData.name = updateUserDto.name;
    if (updateUserDto.username !== undefined)
      updateData.username = updateUserDto.username;
    if (updateUserDto.departmentId !== undefined) {
      await this.ensureDepartmentExists(updateUserDto.departmentId);
      updateData.departmentId = updateUserDto.departmentId;
    }
    if (updateUserDto.postId !== undefined) {
      // postId 为 null 表示解绑岗位，否则校验岗位存在后绑定
      if (updateUserDto.postId === null) {
        updateData.postId = null;
      } else {
        await this.ensurePostExists(updateUserDto.postId);
        updateData.postId = updateUserDto.postId;
      }
    }
    if (updateUserDto.roles !== undefined)
      updateData.roles = toCsvArray(updateUserDto.roles);
    if (updateUserDto.status !== undefined)
      updateData.status = updateUserDto.status;
    if (updateUserDto.email !== undefined)
      updateData.email = updateUserDto.email;
    if (updateUserDto.phone !== undefined)
      updateData.phone = updateUserDto.phone;
    if (updateUserDto.avatar !== undefined)
      updateData.avatar = updateUserDto.avatar;

    // 执行更新
    // updateMany 返回 { count }，count 表示受影响的行数
    const result = await this.prisma.user.updateMany({
      where: { id: userId, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('更新用户信息失败');
    }

    // 安全闭环:禁用用户立即踢出其在线会话(守卫的 status 校验作为兜底)
    if (updateData.status === false) {
      await this.tokenStoreService.removeSession(String(userId));
    }
    // 角色/部门变更影响权限与数据范围缓存,失效该用户缓存
    if (
      updateData.roles !== undefined ||
      updateData.departmentId !== undefined
    ) {
      await this.tokenStoreService.invalidateUserCache(String(userId));
    }

    return {
      code: 200,
      message: '用户信息更新成功',
      data: null,
    };
  }

  /**
   * 删除用户
   *
   * @description
   * 软删除用户（不会真正删除记录）
   * 软删除会将 deleteTime 字段设置为当前时间
   * 查询时会过滤掉已软删除的记录
   *
   * @param {string} id - 用户 ID
   * @returns 删除结果响应
   * @throws {BadRequestException} 用户不存在或删除失败
   */
  async deleteUser(id: string) {
    const userId = Number(id);

    // 检查用户是否存在
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deleteTime: null },
    });
    if (!user) {
      throw new BadRequestException('该用户不存在');
    }

    // 执行软删除
    // updateMany 将 deleteTime 置为当前时间，而不是真正删除记录
    const result = await this.prisma.user.updateMany({
      where: { id: userId, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除用户失败');
    }

    // 安全闭环:删除用户立即踢出其在线会话
    await this.tokenStoreService.removeSession(String(userId));
    // 删除影响数据范围缓存,失效该用户缓存
    await this.tokenStoreService.invalidateUserCache(String(userId));

    return {
      code: 200,
      message: '用户删除成功',
      data: null,
    };
  }

  /**
   * 获取用户列表
   *
   * @description
   * 分页查询用户列表
   * 支持按用户名、姓名、邮箱、电话、状态筛选
   *
   * @param {UserListQueryDto} query - 查询参数
   * @param {string} userId - 当前登录用户 ID(JWT sub),用于数据范围过滤
   * @returns 用户列表响应
   */
  async getUserList(query: UserListQueryDto, userId: string) {
    // 解构分页参数
    const { pageNum = 1, pageSize = 10 } = query;

    // 列表条件(与导出共用,含数据权限过滤)
    const where = await this.buildUserListWhere(query, userId);

    // 执行分页查询
    // findMany + count 替代 findAndCount
    // skip: 跳过的记录数，用于分页
    // take: 获取的记录数，即每页数量
    // orderBy: 排序方式
    const users = await this.prisma.user.findMany({
      where,
      skip: (pageNum - 1) * pageSize, // 计算跳过的记录数
      take: pageSize, // 每页数量
      orderBy: { createTime: 'desc' }, // 按创建时间倒序
    });
    const total = await this.prisma.user.count({ where });

    // 移除密码字段并补充部门名称
    const userList = await this.appendDepartmentNames(users);

    return {
      code: 200,
      message: 'success',
      data: { list: userList, total, pageNum, pageSize },
    };
  }

  /**
   * 导出用户列表(遵循数据权限,不分页,上限 10 万行)
   *
   * @param query 列表筛选参数(与列表页一致)
   * @param userId 当前登录用户 ID(用于数据权限)
   * @returns xlsx Buffer 与文件名
   */
  async exportUsers(query: UserListQueryDto, userId: string) {
    const where = await this.buildUserListWhere(query, userId);
    const users = await this.prisma.user.findMany({
      where,
      orderBy: { createTime: 'desc' },
      take: UserService.EXPORT_MAX_ROWS,
    });
    // 补充部门/岗位名称与角色名映射
    const [enriched, roleRows] = await Promise.all([
      this.appendDepartmentNames(users),
      this.prisma.role.findMany({ where: { deleteTime: null } }),
    ]);
    const roleNameMap = new Map(roleRows.map((r) => [r.id, r.name]));

    type ExportRow = (typeof enriched)[number];
    const columns: ExcelColumn<ExportRow>[] = [
      { header: 'ID', key: 'id', width: 8 },
      { header: '用户名', key: 'username', width: 16 },
      { header: '姓名', key: 'name', width: 12 },
      { header: '部门', key: 'departmentName', width: 16 },
      { header: '岗位', key: 'postName', width: 14 },
      { header: '手机', key: 'phone', width: 15 },
      { header: '邮箱', key: 'email', width: 22 },
      {
        header: '状态',
        key: 'status',
        width: 8,
        formatter: (r) => (r.status ? '启用' : '禁用'),
      },
      {
        header: '角色',
        key: 'roleNames',
        width: 20,
        formatter: (r) =>
          r.roles
            .map((id) => roleNameMap.get(Number(id)) ?? String(id))
            .join('、'),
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
      enriched,
      '用户列表',
    );
    return { buffer, filename: `用户列表_${dayjs().format('YYYYMMDD')}.xlsx` };
  }

  /**
   * 生成用户导入模板(示例 sheet + 填写说明 sheet)
   */
  async getUserImportTemplate() {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('用户导入');
    const headers = [
      '用户名*',
      '姓名*',
      '部门ID*',
      '初始密码',
      '手机',
      '邮箱',
      '角色ID(多个逗号分隔)',
    ];
    sheet.columns = headers.map((h) => ({ header: h, key: h, width: 24 }));
    sheet.addRow({
      '用户名*': 'zhangsan',
      '姓名*': '张三',
      '部门ID*': 1,
      初始密码: '123456',
      手机: '13800000000',
      邮箱: 'zhangsan@example.com',
      '角色ID(多个逗号分隔)': '1,2',
    });
    sheet.addRow({
      '用户名*': 'lisi',
      '姓名*': '李四',
      '部门ID*': 2,
      初始密码: '',
      手机: '',
      邮箱: '',
      '角色ID(多个逗号分隔)': '',
    });

    const tips = workbook.addWorksheet('填写说明');
    const tipLines = [
      '1. 标 * 为必填:用户名、姓名、部门ID',
      '2. 初始密码为空时使用系统默认密码 Abc123456;非空时至少 6 位且需包含字母和数字',
      '3. 部门ID / 角色ID 可在对应管理页面查看',
      '4. 用户名不能与现有用户或表内其他行重复',
      '5. 任一行校验失败将整体不入库,并提示全部错误行',
      '6. 单次最多导入 1000 行',
      '7. 第一期仅支持新增用户,不支持按用户名更新',
    ];
    tipLines.forEach((t) => tips.addRow([t]));
    tips.getColumn(1).width = 60;

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return {
      buffer,
      filename: `用户导入模板_${dayjs().format('YYYYMMDD')}.xlsx`,
    };
  }

  /**
   * 批量导入用户(全回滚:任一行校验失败整体不入库,返回全部错误行明细)
   *
   * 表头映射:用户名* / 姓名* / 部门ID* / 初始密码 / 手机 / 邮箱 / 角色ID(多个逗号分隔)
   */
  async importUsers(file: { buffer: Buffer }) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('请上传文件');
    }
    const parsed = await this.excelService.readWorksheetRows(file.buffer);
    if (parsed.length === 0) {
      throw new BadRequestException('文件中没有数据');
    }
    if (parsed.length > 1000) {
      throw new BadRequestException('单次最多导入 1000 行');
    }

    const errors: string[] = [];
    const seenUsernames = new Set<string>();
    interface PendingUser {
      username: string;
      name: string;
      departmentId: number;
      password: string;
      phone: string | null;
      email: string | null;
      roleIds: number[];
    }
    const pending: PendingUser[] = [];

    // 行级校验(必填/格式/表内唯一)
    for (const r of parsed) {
      const v = r.values;
      const username = String(v['用户名*'] ?? '').trim();
      const name = String(v['姓名*'] ?? '').trim();
      const departmentId = Number(v['部门ID*']);
      const rawPassword = String(v['初始密码'] ?? '').trim();
      const phone = String(v['手机'] ?? '').trim() || null;
      const email = String(v['邮箱'] ?? '').trim() || null;
      const roleRaw = String(v['角色ID(多个逗号分隔)'] ?? '').trim();

      if (!username) {
        errors.push(`第${r.rowNumber}行:用户名不能为空`);
        continue;
      }
      if (!name) {
        errors.push(`第${r.rowNumber}行:姓名不能为空`);
        continue;
      }
      if (!Number.isInteger(departmentId) || departmentId <= 0) {
        errors.push(`第${r.rowNumber}行:部门ID无效`);
        continue;
      }
      if (rawPassword) {
        const pwdCheck = validatePasswordComplexity(rawPassword);
        if (!pwdCheck.valid) {
          errors.push(`第${r.rowNumber}行:初始密码${pwdCheck.message}`);
          continue;
        }
      }
      if (seenUsernames.has(username)) {
        errors.push(`第${r.rowNumber}行:用户名 ${username} 在表内重复`);
        continue;
      }
      seenUsernames.add(username);
      const roleIds = roleRaw
        ? roleRaw
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isInteger(n) && n > 0)
        : [];
      pending.push({
        username,
        name,
        departmentId,
        password: rawPassword || UserService.IMPORT_DEFAULT_PASSWORD,
        phone,
        email,
        roleIds,
      });
    }

    // 库内唯一性(一次 in 查询)
    if (pending.length > 0) {
      const existing = await this.prisma.user.findMany({
        where: {
          username: { in: pending.map((p) => p.username) },
          deleteTime: null,
        },
        select: { username: true },
      });
      const existingSet = new Set(existing.map((u) => u.username));
      for (const p of pending) {
        if (existingSet.has(p.username)) {
          errors.push(`用户名 ${p.username} 已存在`);
        }
      }
    }
    // 部门存在性(未删除)
    const deptIds = Array.from(new Set(pending.map((p) => p.departmentId)));
    const depts = deptIds.length
      ? await this.prisma.department.findMany({
          where: { id: { in: deptIds }, deleteTime: null },
          select: { id: true },
        })
      : [];
    const deptSet = new Set(depts.map((d) => d.id));
    for (const p of pending) {
      if (!deptSet.has(p.departmentId)) {
        errors.push(`用户名 ${p.username}:部门不存在`);
      }
    }
    // 角色存在性(未删除)
    const allRoleIds = Array.from(new Set(pending.flatMap((p) => p.roleIds)));
    const roles = allRoleIds.length
      ? await this.prisma.role.findMany({
          where: { id: { in: allRoleIds }, deleteTime: null },
          select: { id: true },
        })
      : [];
    const roleSet = new Set(roles.map((r) => r.id));
    for (const p of pending) {
      for (const rid of p.roleIds) {
        if (!roleSet.has(rid)) {
          errors.push(`用户名 ${p.username}:角色ID ${rid} 不存在`);
        }
      }
    }

    // 全回滚:任一错误直接抛出,整体不入库
    if (errors.length > 0) {
      throw new BadRequestException(
        `导入失败,共 ${errors.length} 处错误:\n${errors.join('\n')}`,
      );
    }

    // 全部通过才入库(事务,同一明文密码复用同一哈希)
    const saltRounds = process.env.BCRYPT_SALT
      ? parseInt(process.env.BCRYPT_SALT)
      : 10;
    const passwordHashByPwd = new Map<string, string>();
    await this.prisma.$transaction(
      pending.map((p) => {
        let hash = passwordHashByPwd.get(p.password);
        if (!hash) {
          hash = bcrypt.hashSync(p.password, saltRounds);
          passwordHashByPwd.set(p.password, hash);
        }
        return this.prisma.user.create({
          data: {
            name: p.name,
            username: p.username,
            departmentId: p.departmentId,
            status: true,
            phone: p.phone,
            email: p.email,
            password: hash,
            roles: p.roleIds.length ? toCsvArray(p.roleIds) : '',
          },
        });
      }),
    );
    return {
      code: 200,
      message: `成功导入 ${pending.length} 条`,
      data: { success: pending.length },
    };
  }

  /**
   * 更新当前用户资料
   *
   * @description
   * 个人中心编辑自己资料使用，只允许修改姓名/邮箱/电话/头像。
   * 用户 ID 从 JWT 中获取，不信任前端传入。
   *
   * @param {string} userId - 当前登录用户 ID（来自 JWT）
   * @param {UpdateProfileDto} updateProfileDto - 资料更新参数
   * @returns 更新结果响应
   * @throws {NotFoundException} 用户不存在
   * @throws {BadRequestException} 更新失败
   */
  async updateProfile(userId: string, updateProfileDto: UpdateProfileDto) {
    const id = Number(userId);

    // 先查询用户是否存在
    const user = await this.prisma.user.findFirst({
      where: { id, deleteTime: null },
    });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    // 只更新传入的字段，username/roles/status/departmentId 不允许个人修改
    const updateData: Prisma.UserUpdateManyMutationInput = {};
    if (updateProfileDto.name !== undefined)
      updateData.name = updateProfileDto.name;
    if (updateProfileDto.email !== undefined)
      updateData.email = updateProfileDto.email;
    if (updateProfileDto.phone !== undefined)
      updateData.phone = updateProfileDto.phone;
    if (updateProfileDto.avatar !== undefined)
      updateData.avatar = updateProfileDto.avatar;

    const result = await this.prisma.user.updateMany({
      where: { id, deleteTime: null },
      data: updateData,
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('资料更新失败');
    }

    return {
      code: 200,
      message: '资料更新成功',
      data: null,
    };
  }

  /**
   * 重置密码
   *
   * @description
   * 用户重置自己的密码
   * 需要验证旧密码，然后设置新密码
   *
   * @param {string} userId - 用户 ID
   * @param {ResetPasswordDto} resetPasswordDto - 重置密码参数
   * @returns 重置结果响应
   * @throws {NotFoundException} 用户不存在
   * @throws {UnauthorizedException} 原密码错误
   * @throws {BadRequestException} 重置失败
   */
  async resetPassword(userId: string, resetPasswordDto: ResetPasswordDto) {
    // 查询用户
    const userToUpdate = await this.prisma.user.findFirst({
      where: { id: Number(userId), deleteTime: null },
    });
    if (!userToUpdate) {
      throw new NotFoundException('用户不存在');
    }

    // 验证旧密码
    // bcrypt.compareSync(明文密码, 加密密码) 返回是否匹配
    const passwordMatch = bcrypt.compareSync(
      resetPasswordDto.oldPassword,
      userToUpdate.password,
    );
    if (!passwordMatch) {
      throw new UnauthorizedException('原密码错误');
    }

    // 新密码复杂度校验(≥6 位且必须包含字母和数字)
    const pwdCheck = validatePasswordComplexity(resetPasswordDto.newPassword);
    if (!pwdCheck.valid) {
      throw new BadRequestException(pwdCheck.message);
    }

    // 加密新密码
    const saltRounds = process.env.BCRYPT_SALT
      ? parseInt(process.env.BCRYPT_SALT)
      : 10;
    const hash = bcrypt.hashSync(resetPasswordDto.newPassword, saltRounds);

    // 更新密码
    const result = await this.prisma.user.updateMany({
      where: { id: Number(userId), deleteTime: null },
      data: { password: hash },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('密码重置失败');
    }

    // 安全闭环:修改密码后立即踢出当前会话,需重新登录
    await this.tokenStoreService.removeSession(userId);

    return {
      code: 200,
      message: '密码重置成功',
      data: null,
    };
  }
}
