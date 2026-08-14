/**
 * 日志模块定义
 *
 * 【业务说明】
 * 日志模块提供三类日志能力：
 * 1. 系统文件日志（Winston 生成，daily-rotate 轮转），查询与清理；
 * 2. 登录日志（login_log 表），由登录流程写入，分页查询与清空；
 * 3. 操作日志（operation_log 表），由 @OperationLog + OperationLogInterceptor 写入，
 *    分页查询与清空。
 *
 * 【数据库说明】
 * 登录/操作日志存入 PostgreSQL（通过全局 PrismaModule 访问），文件日志仍在 logs 目录。
 * 导出 LogService 供 AuthModule（登录日志）与全局 OperationLogInterceptor（操作日志）使用。
 */

import { Module } from '@nestjs/common';
import { SystemLogController } from './log.controller';
import { LogService } from './log.service';

/**
 * 日志模块类
 */
@Module({
  controllers: [SystemLogController],
  providers: [LogService],
  exports: [LogService],
})
export class LogModule {}
