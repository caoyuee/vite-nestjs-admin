/**
 * @file jwt-auth.guard.ts
 * @description JWT 认证守卫 - 保护需要登录才能访问的接口
 *
 * 守卫概念说明：
 * - 守卫（Guard）用于判断请求是否有权限继续执行
 * - 返回 true 表示允许继续，返回 false 或抛出异常表示拒绝
 * - 类似于 Vue Router 的导航守卫 beforeEach
 *
 * 类比前端：
 * - 类似于 Vue Router 的路由守卫 router.beforeEach
 * - 类似于 Axios 请求拦截器中检查 token
 * - 在请求到达 Controller 之前进行权限验证
 *
 * 执行顺序：
 * 1. 请求进入
 * 2. 中间件处理
 * 3. 守卫判断（当前文件）
 * 4. 拦截器处理
 * 5. 管道处理
 * 6. Controller 处理
 */

import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { TokenStoreService } from '../services/token-store.service';
import { PrismaService } from '../services/prisma.service';
import type { Request } from 'express';
import type { JwtPayload } from '../interfaces/response.interface';

/**
 * JWT 认证守卫
 *
 * @class JwtAuthGuard
 * @extends AuthGuard('jwt')
 *
 * @description
 * 继承 Passport 的 AuthGuard('jwt')，自动调用 JwtStrategy 验证 token
 *
 * 工作流程：
 * 1. AuthGuard('jwt') 从请求头提取 token
 * 2. 调用 JwtStrategy 验证 token
 * 3. JwtStrategy.validate() 的返回值被设置到 request.user
 * 4. 如果验证失败，自动抛出 UnauthorizedException
 *
 * 使用方式：
 * 1. 全局使用：在 AppModule 中注册为 APP_GUARD
 * 2. 局部使用：@UseGuards(JwtAuthGuard)
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  /**
   * 构造函数
   *
   * @param reflector - 用于读取装饰器元数据（@Public() 等）
   * @param tokenStore - 会话存储服务（全局模块提供），用于主动失效比对
   * @param prisma - Prisma 数据库服务（全局模块提供），用于校验用户状态
   */
  constructor(
    private reflector: Reflector,
    private readonly tokenStore: TokenStoreService,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  /**
   * 守卫核心方法
   *
   * @param {ExecutionContext} context - 执行上下文
   * @returns {boolean | Promise<boolean>} true 表示允许继续
   *
   * @throws {UnauthorizedException} 当用户未登录时抛出
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // Passport 验证签名与过期时间
    await super.canActivate(context);

    // 主动失效比对：请求 token 必须与 Redis 存储一致（登出/强退/被顶号后立即失效）
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user as JwtPayload | undefined;
    const authorization = request.headers.authorization;
    if (!user?.sub || !authorization) {
      throw new UnauthorizedException('未授权，请先登录');
    }
    const token = authorization.replace(/^Bearer\s+/i, '');
    try {
      const valid = await this.tokenStore.isTokenValid(user.sub, token);
      if (!valid) {
        throw new UnauthorizedException('登录已失效，请重新登录');
      }
      // 用户状态校验：禁用/已删除用户的旧会话立即失效（兜底，禁用/删除时会主动清会话）
      const dbUser = await this.prisma.user.findFirst({
        where: { id: Number(user.sub), deleteTime: null },
        select: { status: true },
      });
      if (!dbUser || !dbUser.status) {
        throw new UnauthorizedException('账号已被禁用，请联系管理员');
      }
      // 滑动续期:活跃会话剩余 TTL 低于阈值时续满(失败静默,不影响本次请求)
      await this.tokenStore.renewSessionTtlIfNeeded(user.sub);
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      // Redis 故障 fail-closed：拒绝请求，安全优先
      throw new UnauthorizedException('登录状态校验失败，请重新登录');
    }
    return true;
  }

  /**
   * 处理认证失败的情况
   *
   * @description
   * 重写 handleRequest 方法，自定义错误处理
   *
   * @param err - 错误对象
   * @param user - 用户信息（验证成功时）
   * @param info - 附加信息
   * @returns 用户信息
   */
  handleRequest<TUser = JwtPayload>(
    err: Error | null,
    user: TUser | false | null,
    _info: unknown,
  ): TUser {
    if (err) {
      throw err;
    }

    if (!user) {
      throw new UnauthorizedException('未授权，请先登录');
    }

    return user;
  }
}
