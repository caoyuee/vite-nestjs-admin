/**
 * @file operation-log.decorator.ts
 * @description 操作日志装饰器 - 标记需要记录操作日志的 Controller 方法
 *
 * 【用法】
 * 在写操作（POST/PUT/DELETE）方法上标记模块名称：
 * @OperationLog('用户管理')
 * @Post()
 * createUser(...) {}
 *
 * 配合全局 OperationLogInterceptor 使用：
 * 拦截器通过 Reflector 读取本装饰器设置的元数据，
 * 只有带 @OperationLog 的方法才会记录操作日志。
 */

import { SetMetadata } from '@nestjs/common';

/** 操作日志元数据的 Key，供拦截器读取 */
export const OPERATION_LOG_KEY = 'operation_log_key';

/**
 * 操作日志装饰器
 *
 * @param module - 所属业务模块名称，如 '用户管理'、'角色管理'
 */
export const OperationLog = (module: string) =>
  SetMetadata(OPERATION_LOG_KEY, module);
