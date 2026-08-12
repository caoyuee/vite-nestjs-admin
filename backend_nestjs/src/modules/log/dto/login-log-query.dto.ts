/**
 * 登录日志查询参数的数据传输对象（DTO）
 *
 * 【业务场景】
 * 用于登录日志列表页面的查询和筛选
 */
import { IsOptional, IsString, IsInt, Min, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 登录日志查询参数的 DTO 类
 */
export class LoginLogQueryDto {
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

  /** 登录用户名筛选 */
  @ApiPropertyOptional({ description: '用户名' })
  @IsOptional()
  @IsString()
  username?: string;

  /** 登录结果筛选 */
  @ApiPropertyOptional({ description: '登录状态：true=成功 false=失败' })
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
