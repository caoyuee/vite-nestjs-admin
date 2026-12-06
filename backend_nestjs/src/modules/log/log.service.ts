/**
 * 日志服务
 *
 * 【业务说明】
 * 日志服务负责两类日志：
 * 1. 文件系统日志（Winston 生成，daily-rotate 按日期轮转），支持查询与清理。
 * 2. 数据库业务日志（登录日志 login_log、操作日志 operation_log），
 *    由登录流程和 @OperationLog 拦截器写入，支持分页查询与清空。
 */

import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../common/services/prisma.service';
import { DataScopeService } from '../../common/services/data-scope.service';
import { ExcelService } from '../../common/services/excel.service';
import dayjs from 'dayjs';
import { LogQueryDto } from './dto/log-query.dto';
import { ClearLogDto } from './dto/clear-log.dto';
import { LoginLogQueryDto } from './dto/login-log-query.dto';
import { OperationLogQueryDto } from './dto/operation-log-query.dto';

/** 日志条目接口（文件日志） */
export interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
  trace?: string;
  method?: string;
  url?: string;
  status?: number;
  duration?: string;
  ip?: string;
  username?: string;
  statusCode?: number;
  userId?: string;
  error?: string;
  query?: unknown;
}

/** 日志查询结果接口 */
export interface LogQueryResult {
  list: LogEntry[];
  total: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}

/** 清理日志结果接口 */
export interface ClearLogsResult {
  deletedFiles: string[];
  deletedCount: number;
  retainedFiles: string[];
}

/**
 * 日志服务类
 */
@Injectable()
export class LogService {
  // 日志根目录路径
  private readonly logRootDir = path.join(process.cwd(), 'logs');

  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScopeService: DataScopeService,
    private readonly excelService: ExcelService,
  ) {}

  /**
   * 匹配指定前缀的日志文件路径列表（兼容 daily-rotate 的日期命名）
   *
   * @param prefix - 文件前缀，如 'combined'、'error'
   * @returns 匹配的文件绝对路径数组
   */
  private getLogFiles(prefix: string): string[] {
    let files: string[] = [];
    try {
      if (fs.existsSync(this.logRootDir)) {
        files = fs
          .readdirSync(this.logRootDir)
          .filter((name) => name.startsWith(`${prefix}.log`))
          .map((name) => path.join(this.logRootDir, name));
      }
    } catch (err) {
      console.error(`[日志] 读取日志目录失败: ${this.logRootDir}`, err);
    }
    return files;
  }

  /**
   * 获取系统日志（文件日志）
   *
   * 读取 logs 目录下 combined 与 error 前缀的 daily-rotate 文件，
   * 解析每行 JSON，按时间/级别/关键字筛选后倒序分页。
   */
  getLogs(options: LogQueryDto): LogQueryResult {
    const {
      pageNumber = 1,
      pageSize = 10,
      level,
      keyword,
      startTime,
      endTime,
    } = options;

    const allLogs: LogEntry[] = [];

    const parseTimestamp = (timestamp: string): Date => {
      const match = timestamp.match(
        /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/,
      );
      if (match) {
        const [, year, month, day, hour, minute, second] = match.map(Number);
        return new Date(year, month - 1, day, hour, minute, second);
      }
      return new Date(timestamp);
    };

    const readLogFile = (filename: string) => {
      try {
        if (fs.existsSync(filename)) {
          const content = fs.readFileSync(filename, 'utf-8');
          const lines = content.split('\n').filter((line) => line.trim());
          lines.forEach((line) => {
            try {
              // 日志行按 LogEntry 结构收窄,缺失字段由默认值兜底
              const log = JSON.parse(line) as Partial<LogEntry>;
              allLogs.push({
                timestamp: log.timestamp || '',
                level: log.level || 'info',
                message: log.message || '',
                trace: log.trace,
                method: log.method,
                url: log.url,
                ip: log.ip,
                userId: log.userId,
                username: log.username,
                statusCode: log.statusCode || log.status,
                duration: log.duration,
                query: log.query,
              });
            } catch {
              // JSON 解析失败，忽略该行
            }
          });
        }
      } catch (err) {
        console.error(`读取日志文件失败: ${filename}`, err);
      }
    };

    for (const prefix of ['combined', 'error']) {
      for (const filePath of this.getLogFiles(prefix)) {
        readLogFile(filePath);
      }
    }

    let filteredLogs = allLogs;

    if (startTime || endTime) {
      filteredLogs = filteredLogs.filter((log) => {
        if (!log.timestamp) return false;
        const logDate = parseTimestamp(log.timestamp);
        if (startTime) {
          const startDate = parseTimestamp(startTime + ' 00:00:00');
          if (logDate < startDate) return false;
        }
        if (endTime) {
          const endDate = parseTimestamp(endTime + ' 23:59:59');
          if (logDate > endDate) return false;
        }
        return true;
      });
    }

    if (level) {
      filteredLogs = filteredLogs.filter((log) => log.level === level);
    }

    if (keyword) {
      const lowerKeyword = keyword.toLowerCase();
      filteredLogs = filteredLogs.filter((log) => {
        const messageMatch = log.message?.toLowerCase().includes(lowerKeyword);
        const traceMatch = log.trace?.toLowerCase().includes(lowerKeyword);
        return messageMatch || traceMatch;
      });
    }

    filteredLogs.sort((a, b) => {
      const timeA = a.timestamp ? parseTimestamp(a.timestamp).getTime() : 0;
      const timeB = b.timestamp ? parseTimestamp(b.timestamp).getTime() : 0;
      return timeB - timeA;
    });

    const total = filteredLogs.length;
    const startIndex = (pageNumber - 1) * pageSize;
    const list = filteredLogs.slice(startIndex, startIndex + pageSize);

    return {
      list,
      total,
      pageNumber,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /**
   * 清理系统日志（文件日志）
   *
   * 按条件筛选要删除的日志行，保留其余内容写回；若文件全部删除则删除文件。
   */
  clearLogs(options?: ClearLogDto): ClearLogsResult {
    const { startTime, endTime, level, keyword } = options || {};

    let deletedCount = 0;
    const deletedFiles: string[] = [];
    const retainedFiles: string[] = [];

    const parseTimestamp = (timestamp: string): Date => {
      const match = timestamp.match(
        /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/,
      );
      if (match) {
        const [, year, month, day, hour, minute, second] = match.map(Number);
        return new Date(year, month - 1, day, hour, minute, second);
      }
      return new Date(timestamp);
    };

    const shouldDelete = (log: LogEntry): boolean => {
      if (startTime || endTime) {
        if (!log.timestamp) return false;
        const logDate = parseTimestamp(log.timestamp);
        if (startTime) {
          const startDate = parseTimestamp(startTime + ' 00:00:00');
          if (logDate < startDate) return false;
        }
        if (endTime) {
          const endDate = parseTimestamp(endTime + ' 23:59:59');
          if (logDate > endDate) return false;
        }
      }

      if (level && log.level !== level) {
        return false;
      }

      if (keyword) {
        const lowerKeyword = keyword.toLowerCase();
        const messageMatch = log.message?.toLowerCase().includes(lowerKeyword);
        const traceMatch = log.trace?.toLowerCase().includes(lowerKeyword);
        if (!messageMatch && !traceMatch) {
          return false;
        }
      }

      return true;
    };

    const processLogFile = (filePath: string) => {
      if (!fs.existsSync(filePath)) {
        return;
      }

      try {
        const content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split('\n').filter((line) => line.trim());
        if (lines.length === 0) {
          return;
        }

        const retainedLines: string[] = [];
        let fileDeletedCount = 0;

        for (const line of lines) {
          try {
            const log = JSON.parse(line) as LogEntry;
            if (shouldDelete(log)) {
              fileDeletedCount++;
            } else {
              retainedLines.push(line);
            }
          } catch {
            retainedLines.push(line);
          }
        }

        deletedCount += fileDeletedCount;

        if (fileDeletedCount > 0) {
          const basename = path.basename(filePath);
          if (retainedLines.length === 0) {
            fs.unlinkSync(filePath);
            deletedFiles.push(basename);
          } else {
            fs.writeFileSync(
              filePath,
              retainedLines.join('\n') + '\n',
              'utf-8',
            );
            deletedFiles.push(basename);
          }
        } else {
          retainedFiles.push(path.basename(filePath));
        }
      } catch (err) {
        console.error(`[日志清理] 处理日志文件失败: ${filePath}`, err);
      }
    };

    for (const prefix of ['combined', 'error']) {
      for (const filePath of this.getLogFiles(prefix)) {
        processLogFile(filePath);
      }
    }

    return {
      deletedCount,
      deletedFiles,
      retainedFiles,
    };
  }

  /**
   * 记录登录日志
   *
   * 由登录流程调用。写入失败只打印日志，不抛出异常（登录本身不应被日志阻塞）。
   */
  async recordLoginLog(data: {
    username: string;
    ip: string;
    location?: string;
    browser?: string;
    os?: string;
    status: boolean;
    message?: string;
  }): Promise<void> {
    try {
      await this.prisma.loginLog.create({
        data: {
          username: data.username,
          ip: data.ip,
          location: data.location,
          browser: data.browser,
          os: data.os,
          status: data.status,
          message: data.message,
        },
      });
    } catch (err) {
      console.error('[登录日志] 写入失败:', err);
    }
  }

  /**
   * 记录操作日志
   *
   * 由 OperationLogInterceptor 调用。写入失败只打印日志，不影响业务响应。
   */
  async recordOperationLog(data: {
    userId?: number | null;
    username?: string;
    module: string;
    method: string;
    url: string;
    params?: Prisma.InputJsonValue;
    status: boolean;
    message?: string;
    duration?: number;
    ip?: string;
  }): Promise<void> {
    try {
      await this.prisma.operationLog.create({
        data: {
          userId: data.userId,
          username: data.username,
          module: data.module,
          method: data.method,
          url: data.url,
          params: (data.params as Prisma.InputJsonValue) ?? undefined,
          status: data.status,
          message: data.message,
          duration: data.duration,
          ip: data.ip,
        },
      });
    } catch (err) {
      console.error('[操作日志] 写入失败:', err);
    }
  }

  /**
   * 分页查询登录日志
   */
  async getLoginLogs(options: LoginLogQueryDto, userId: string) {
    const { pageNumber = 1, pageSize = 10 } = options;

    const where = await this.buildLoginLogFilter(options, userId);

    const [list, total] = await Promise.all([
      this.prisma.loginLog.findMany({
        where,
        orderBy: { createTime: 'desc' },
        skip: (pageNumber - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.loginLog.count({ where }),
    ]);

    return { list, total, pageNum: pageNumber, pageSize };
  }

  /**
   * 清空登录日志
   */
  async clearLoginLogs(): Promise<void> {
    await this.prisma.loginLog.deleteMany({});
  }

  /**
   * 分页查询操作日志
   */
  async getOperationLogs(options: OperationLogQueryDto, userId: string) {
    const { pageNumber = 1, pageSize = 10 } = options;

    const where = await this.buildOperationLogFilter(options, userId);

    const [list, total] = await Promise.all([
      this.prisma.operationLog.findMany({
        where,
        orderBy: { createTime: 'desc' },
        skip: (pageNumber - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.operationLog.count({ where }),
    ]);

    return { list, total, pageNum: pageNumber, pageSize };
  }

  /**
   * 构建登录日志查询条件(列表与导出共用,含数据权限)
   *
   * LoginLog 无 userId,数据范围按 username 集合过滤。
   */
  private async buildLoginLogFilter(options: LoginLogQueryDto, userId: string) {
    const { username, status, startTime, endTime } = options;

    const where: Prisma.LoginLogWhereInput = {
      username: username ? { contains: username } : undefined,
      status,
      createTime: {
        gte: startTime ? new Date(`${startTime} 00:00:00`) : undefined,
        lte: endTime ? new Date(`${endTime} 23:59:59`) : undefined,
      },
    };

    // 数据权限:仅可见范围内用户的登录日志
    const scope = await this.dataScopeService.resolveScope(userId);
    Object.assign(where, await this.dataScopeService.buildLoginLogWhere(scope));
    return where;
  }

  /**
   * 构建操作日志查询条件(列表与导出共用,含数据权限)
   */
  private async buildOperationLogFilter(
    options: OperationLogQueryDto,
    userId: string,
  ) {
    const {
      module,
      username,
      status,
      startTime,
      endTime,
      paramsText,
      durationMin,
      durationMax,
    } = options;

    const where: Prisma.OperationLogWhereInput = {
      module: module ? { contains: module } : undefined,
      username: username ? { contains: username } : undefined,
      status,
      createTime: {
        gte: startTime ? new Date(`${startTime} 00:00:00`) : undefined,
        lte: endTime ? new Date(`${endTime} 23:59:59`) : undefined,
      },
      // 参数 JSON 全文搜索(PG jsonb 字符串包含匹配)
      ...(paramsText
        ? {
            params: {
              string_contains: paramsText,
            },
          }
        : {}),
      duration: {
        gte: durationMin ?? undefined,
        lte: durationMax ?? undefined,
      },
    };

    // 数据权限:仅可见范围内用户的操作日志
    const scope = await this.dataScopeService.resolveScope(userId);
    Object.assign(
      where,
      await this.dataScopeService.buildOwnerWhere(scope, 'userId'),
    );
    return where;
  }

  /**
   * 导出登录日志(遵循数据权限,不分页,上限 10 万行)
   */
  async exportLoginLogs(options: LoginLogQueryDto, userId: string) {
    const where = await this.buildLoginLogFilter(options, userId);
    const rows = await this.prisma.loginLog.findMany({
      where,
      orderBy: { createTime: 'desc' },
      take: 100000,
    });

    const columns = [
      { header: '用户名', key: 'username', width: 16 },
      { header: 'IP', key: 'ip', width: 16 },
      { header: '浏览器', key: 'browser', width: 14 },
      { header: '操作系统', key: 'os', width: 14 },
      {
        header: '状态',
        key: 'statusText',
        width: 8,
        formatter: (r: (typeof rows)[number]) => (r.status ? '成功' : '失败'),
      },
      { header: '信息', key: 'message', width: 24 },
      {
        header: '时间',
        key: 'createTimeText',
        width: 20,
        formatter: (r: (typeof rows)[number]) =>
          r.createTime ? dayjs(r.createTime).format('YYYY-MM-DD HH:mm:ss') : '',
      },
    ];
    const buffer = await this.excelService.exportToBuffer(
      columns,
      rows,
      '登录日志',
    );
    return { buffer, filename: `登录日志_${dayjs().format('YYYYMMDD')}.xlsx` };
  }

  /**
   * 导出操作日志(遵循数据权限,不分页,上限 10 万行)
   */
  async exportOperationLogs(options: OperationLogQueryDto, userId: string) {
    const where = await this.buildOperationLogFilter(options, userId);
    const rows = await this.prisma.operationLog.findMany({
      where,
      orderBy: { createTime: 'desc' },
      take: 100000,
    });

    const columns = [
      { header: '用户名', key: 'username', width: 16 },
      { header: '模块', key: 'module', width: 16 },
      { header: '方法', key: 'method', width: 10 },
      { header: 'URL', key: 'url', width: 36 },
      {
        header: '状态',
        key: 'statusText',
        width: 8,
        formatter: (r: (typeof rows)[number]) => (r.status ? '成功' : '失败'),
      },
      { header: '耗时(ms)', key: 'duration', width: 12 },
      { header: 'IP', key: 'ip', width: 16 },
      {
        header: '时间',
        key: 'createTimeText',
        width: 20,
        formatter: (r: (typeof rows)[number]) =>
          r.createTime ? dayjs(r.createTime).format('YYYY-MM-DD HH:mm:ss') : '',
      },
    ];
    const buffer = await this.excelService.exportToBuffer(
      columns,
      rows,
      '操作日志',
    );
    return { buffer, filename: `操作日志_${dayjs().format('YYYYMMDD')}.xlsx` };
  }

  /**
   * 清空操作日志
   */
  async clearOperationLogs(): Promise<void> {
    await this.prisma.operationLog.deleteMany({});
  }
}
