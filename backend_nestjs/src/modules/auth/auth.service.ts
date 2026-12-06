/**
 * @file auth.service.ts
 * @description 认证服务 - 处理登录验证、token 生成等业务逻辑
 *
 * Service 概念说明：
 * - Service（服务）负责业务逻辑处理
 * - 类似于 Vue 的 Store（Pinia/Vuex）中的 actions
 * - 被 Controller 调用，不直接处理 HTTP 请求
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除由 Prisma 手动实现：查询带 deleteTime: null 过滤
 * - roles 为 simple-array 列，读取后用 parseCsvArray 转数组
 */

import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';

import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import { SystemConfigService } from '../config/config.service';
import { parseCsvArray } from '../../utils/prisma-array.util';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from '../../common/interfaces/response.interface';
import { CaptchaService } from './captcha.service';
import { LogService } from '../log/log.service';

/** 登录元信息（来自请求头） */
export interface LoginMeta {
  ip?: string;
  browser?: string;
  os?: string;
}

/**
 * 认证服务
 *
 * @class AuthService
 *
 * @description
 * 负责认证相关的业务逻辑：
 * 1. 验证用户登录
 * 2. 生成 JWT token
 * 3. 管理 token（存储到 Redis）
 * 4. 用户登出（清除 token）
 */
@Injectable() // 标记为可注入的服务
export class AuthService {
  /**
   * 构造函数 - 依赖注入
   *
   * @param {PrismaService} prisma - Prisma 数据库服务（全局模块提供）
   * @param {JwtService} jwtService - JWT 服务
   * @param {TokenStoreService} tokenStore - 会话存储服务（全局模块提供）
   *
   * @Inject(REDIS_CLIENT) 已由 TokenStoreService 内部使用，本服务不再直接操作 Redis
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly tokenStore: TokenStoreService,
    private readonly captchaService: CaptchaService,
    private readonly logService: LogService,
    private readonly systemConfigService: SystemConfigService,
  ) {}

  /** 登录失败锁定默认阈值(系统参数缺省时使用) */
  private static readonly DEFAULT_MAX_FAIL_COUNT = 5;
  /** 默认锁定时长(分钟) */
  private static readonly DEFAULT_LOCK_MINUTES = 10;

  /**
   * 读取登录验证码开关(系统参数,缺省/非法回退为开启)
   */
  private async isCaptchaEnabled(): Promise<boolean> {
    const value = await this.systemConfigService.getValue(
      'system.login.captchaEnabled',
    );
    return value === false ? false : true;
  }

  /**
   * 用户登录
   *
   * @description
   * 登录流程：
   * 1. 根据用户名查询用户
   * 2. 验证密码
   * 3. 生成 JWT token
   * 4. 将 token 存储到 Redis（用于主动失效）
   * 5. 返回 token
   *
   * @param {LoginDto} loginDto - 登录参数（用户名、密码）
   * @returns 包含 token 的响应对象
   * @throws {NotFoundException} 用户不存在
   * @throws {UnauthorizedException} 密码错误
   */
  async login(loginDto: LoginDto, meta?: LoginMeta) {
    // 步骤 0：验证码校验(系统参数 system.login.captchaEnabled 控制,默认开)
    const captchaEnabled = await this.isCaptchaEnabled();
    if (captchaEnabled) {
      await this.captchaService.assertCaptcha(
        loginDto.captchaId ?? '',
        loginDto.captchaCode ?? '',
      );
    }

    // 步骤 1：根据用户名查询用户
    const user = await this.prisma.user.findFirst({
      where: { username: loginDto.username, deleteTime: null },
    });

    // 如果用户不存在，抛出 404 异常（并记录失败日志）
    if (!user) {
      await this.logService.recordLoginLog({
        username: loginDto.username,
        ip: meta?.ip || '未知',
        browser: meta?.browser,
        os: meta?.os,
        status: false,
        message: '用户不存在',
      });
      throw new NotFoundException('用户不存在，请先注册');
    }

    // 登录锁定:密码验证前检查失败计数(参数走系统参数表,缺省 5 次 / 10 分钟)
    const maxFailValue = await this.systemConfigService.getValue(
      'system.login.maxFailCount',
    );
    const lockMinutesValue = await this.systemConfigService.getValue(
      'system.login.lockMinutes',
    );
    const maxFailCount =
      typeof maxFailValue === 'number' && maxFailValue > 0
        ? maxFailValue
        : AuthService.DEFAULT_MAX_FAIL_COUNT;
    const lockMinutes =
      typeof lockMinutesValue === 'number' && lockMinutesValue > 0
        ? lockMinutesValue
        : AuthService.DEFAULT_LOCK_MINUTES;
    const failCount = await this.tokenStore.getFailCount(loginDto.username);
    if (failCount >= maxFailCount) {
      // 提示真实剩余时间:读锁定 key 的 TTL 换算分钟(向上取整,兜底用配置时长)
      const failTtl = await this.tokenStore.getFailTtl(loginDto.username);
      const remainMinutes =
        failTtl > 0 ? Math.max(1, Math.ceil(failTtl / 60)) : lockMinutes;
      await this.logService.recordLoginLog({
        username: loginDto.username,
        ip: meta?.ip || '未知',
        browser: meta?.browser,
        os: meta?.os,
        status: false,
        message: '账号已锁定',
      });
      throw new UnauthorizedException(
        `账号已锁定,请 ${remainMinutes} 分钟后再试`,
      );
    }

    // 步骤 2：验证密码
    // bcrypt.compareSync 对比明文密码和加密后的密码
    // 返回 true 表示密码正确，false 表示密码错误
    const passwordMatch = bcrypt.compareSync(loginDto.password, user.password);
    if (!passwordMatch) {
      await this.tokenStore.recordFail(loginDto.username, lockMinutes);
      const locked = failCount + 1 >= maxFailCount;
      if (locked) {
        await this.logService.recordLoginLog({
          username: loginDto.username,
          ip: meta?.ip || '未知',
          browser: meta?.browser,
          os: meta?.os,
          status: false,
          message: '密码错误次数达上限,账号已锁定',
        });
        throw new UnauthorizedException(
          `密码错误次数已达上限,账号已锁定 ${lockMinutes} 分钟`,
        );
      }
      await this.logService.recordLoginLog({
        username: loginDto.username,
        ip: meta?.ip || '未知',
        browser: meta?.browser,
        os: meta?.os,
        status: false,
        message: '密码错误',
      });
      throw new UnauthorizedException(
        `密码错误,还可尝试 ${maxFailCount - failCount - 1} 次`,
      );
    }

    // 步骤 3：生成 JWT token
    // payload 是 token 中携带的数据
    // roles 为 simple-array 列（逗号分隔字符串），用 parseCsvArray 转数组
    const payload: JwtPayload = {
      sub: String(user.id), // sub (subject) 通常是用户 ID
      username: user.username,
      roles: parseCsvArray(user.roles),
    };

    // 使用 JwtService 生成 token
    // sign 方法会自动添加 iat（签发时间）和 exp（过期时间）
    const token = this.jwtService.sign(payload);

    // 步骤 4：保存 token 与会话信息（单端登录，覆盖旧会话）
    // token 与 token_info 两个 key TTL 同步（7 天），守卫据此比对实现主动失效
    await this.tokenStore.saveSession(user.id, token, {
      username: user.username,
      name: user.name,
      ip: meta?.ip || '未知',
      browser: meta?.browser || 'Unknown',
      os: meta?.os || 'Unknown',
      loginTime: new Date().toISOString(),
    });

    // 登录成功,清除失败锁定计数
    await this.tokenStore.clearFail(loginDto.username);

    // 步骤 5：记录登录成功日志（失败在抛出异常前已记录）
    await this.logService.recordLoginLog({
      username: user.username,
      ip: meta?.ip || '未知',
      browser: meta?.browser,
      os: meta?.os,
      status: true,
      message: '登录成功',
    });

    // 步骤 6：返回 token
    return {
      code: 200,
      message: 'success',
      data: { token },
    };
  }

  /**
   * 用户登出
   *
   * @description
   * 登出流程：
   * 1. 从 Redis 中删除用户的 token
   * 2. 返回成功响应
   *
   * 删除 token 后，即使 token 未过期，也无法通过验证
   * 这就是为什么要把 token 存到 Redis 的原因
   *
   * @param {string} userId - 用户 ID
   * @returns 登出成功响应
   */
  async logout(userId: string) {
    // 删除会话 token 与会话信息（守卫比对后立即失效）
    await this.tokenStore.removeSession(userId);

    return {
      code: 200,
      message: '退出成功',
      data: null,
    };
  }

  /**
   * 验证 token 是否有效
   *
   * @description
   * 检查 Redis 中是否存在该用户的 token，且与传入的 token 一致
   * 用于实现 token 的主动失效
   *
   * @param {string} userId - 用户 ID
   * @param {string} token - JWT token
   * @returns {Promise<boolean>} token 是否有效
   */
  async validateToken(userId: string, token: string): Promise<boolean> {
    return this.tokenStore.isTokenValid(userId, token);
  }
}
