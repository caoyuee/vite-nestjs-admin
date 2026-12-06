/**
 * @file operation-log.interceptor.ts
 * @description 操作日志拦截器 - 自动记录带 @OperationLog 标记的请求
 *
 * 【工作流程】
 * 1. 通过 Reflector 读取处理器上的 @OperationLog 元数据；
 * 2. 无元数据（未标记）的请求直接放行，不记录；
 * 3. 有元数据时记录请求参数（脱敏）、当前用户、IP、耗时；
 * 4. 在响应成功后记录成功日志，异常时记录失败日志；
 * 5. 日志写入异步执行且内部兜底，不阻塞或影响业务响应。
 *
 * 作为 APP_INTERCEPTOR 全局注册，但仅在带 @OperationLog 的路由上生效。
 */
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { OPERATION_LOG_KEY } from '../decorators/operation-log.decorator';
import { LogService } from '../../modules/log/log.service';
import { normalizeIp } from '../../utils/request-meta.util';
import { Prisma } from '../../generated/prisma/client';
import type { JwtPayload } from '../interfaces/response.interface';

type RequestWithUser = Request & { user?: JwtPayload };

/** 需要脱敏的字段名 */
const SENSITIVE_FIELDS = [
  'password',
  'oldPassword',
  'newPassword',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
];

/**
 * 操作日志拦截器
 */
@Injectable()
export class OperationLogInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly logService: LogService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    // 读取 @OperationLog('模块名') 元数据
    const module = this.reflector.get<string>(
      OPERATION_LOG_KEY,
      context.getHandler(),
    );

    if (!module) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const startTime = Date.now();

    const { method, url, ip } = request;
    const user = request.user;
    const userId = user?.sub ? Number(user.sub) : null;
    const username = user?.username;

    // 合并并脱敏请求参数（body + query），存为 JSON
    const params = this.buildParams(request) as
      Prisma.InputJsonValue | undefined;

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - startTime;
          void this.logService.recordOperationLog({
            userId,
            username,
            module,
            method,
            url,
            params,
            status: true,
            message: '操作成功',
            duration,
            ip: normalizeIp(ip),
          });
        },
        error: (error: Error & { message?: string }) => {
          const duration = Date.now() - startTime;
          void this.logService.recordOperationLog({
            userId,
            username,
            module,
            method,
            url,
            params,
            status: false,
            message: error?.message || '操作失败',
            duration,
            ip: normalizeIp(ip),
          });
        },
      }),
    );
  }

  /**
   * 合并 body 与 query，并脱敏敏感字段
   */
  private buildParams(
    request: RequestWithUser,
  ): Record<string, unknown> | undefined {
    const body: unknown = request.body;
    const query = request.query;

    const result: Record<string, unknown> = {};

    if (this.isRecord(body)) {
      Object.assign(result, body);
    }
    if (this.isRecord(query)) {
      for (const [key, value] of Object.entries(query)) {
        if (!(key in result)) {
          result[key] = value;
        }
      }
    }

    for (const field of SENSITIVE_FIELDS) {
      if (field in result) {
        result[field] = '***';
      }
    }

    return Object.keys(result).length > 0 ? result : undefined;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
