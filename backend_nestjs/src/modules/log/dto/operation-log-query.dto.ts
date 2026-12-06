/**
 * 操作日志查询参数的数据传输对象（DTO）
 *
 * 【业务场景】
 * 用于操作日志列表页面的查询和筛选
 */
import { IsOptional, IsString, IsInt, Min, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 操作日志查询参数的 DTO 类
 */
export class OperationLogQueryDto {
  /** 页码 */
  @ApiPropertyOptional({ description: '页码', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNumber?: number = 1;

  /** 每页数量 */
  @ApiPropertyOptional({ description: '每页数量', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number = 10;

  /** 操作模块筛选（如：用户管理、角色管理） */
  @ApiPropertyOptional({ description: '操作模块' })
  @IsOptional()
  @IsString()
  module?: string;

  /** 操作用户名筛选 */
  @ApiPropertyOptional({ description: '用户名' })
  @IsOptional()
  @IsString()
  username?: string;

  /** 参数 JSON 全文搜索(模糊匹配序列化后的请求参数) */
  @ApiPropertyOptional({ description: '参数全文搜索' })
  @IsOptional()
  @IsString()
  paramsText?: string;

  /** 耗时下限(毫秒) */
  @ApiPropertyOptional({ description: '耗时下限(毫秒)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  durationMin?: number;

  /** 耗时上限(毫秒) */
  @ApiPropertyOptional({ description: '耗时上限(毫秒)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  durationMax?: number;

  /** 操作结果筛选 */
  @ApiPropertyOptional({ description: '操作状态：true=成功 false=失败' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  status?: boolean;

  /** 开始日期（yyyy-MM-dd） */
  @ApiPropertyOptional({ description: '开始时间 (yyyy-MM-dd)' })
  @IsOptional()
  @IsString()
  startTime?: string;

  /** 结束日期（yyyy-MM-dd） */
  @ApiPropertyOptional({ description: '结束时间 (yyyy-MM-dd)' })
  @IsOptional()
  @IsString()
  endTime?: string;
}
