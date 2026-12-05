/**
 * @file upload-file.service.ts
 * @description 上传文件服务 - 文件列表、删除、登记
 *
 * 【Prisma 访问说明】
 * - 通过全局注入的 PrismaService 访问数据库
 * - 软删除：查询带 deleteTime: null 过滤，删除用 updateMany 置 deleteTime
 * - 删除时物理删除磁盘文件，失败仅记录日志不阻断
 */

import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../../common/services/prisma.service';
import { DataScopeService } from '../../common/services/data-scope.service';
import { Prisma } from '../../generated/prisma/client';
import { FileListQueryDto } from './dto/file-list-query.dto';

/** 上传文件根目录 */
const UPLOAD_ROOT = path.resolve(process.cwd(), 'resource/upload');

/** 登记文件数据 */
export interface RegisterFileData {
  md5: string;
  originalName: string;
  filename: string;
  path: string;
  mimeType?: string;
  size: number;
  category: string;
  uploaderId?: number;
  uploaderName?: string;
}

/**
 * 上传文件服务
 */
@Injectable()
export class UploadFileService {
  private readonly logger = new Logger(UploadFileService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScopeService: DataScopeService,
  ) {}

  /**
   * 分页查询文件列表
   */
  async getFileList(query: FileListQueryDto, userId: string) {
    const { pageNum = 1, pageSize = 10, ...filters } = query;
    const where: Prisma.UploadFileWhereInput = { deleteTime: null };

    if (filters.category) where.category = filters.category;
    if (filters.originalName)
      where.originalName = { contains: filters.originalName };
    if (filters.uploaderName)
      where.uploaderName = { contains: filters.uploaderName };
    if (filters.startTime || filters.endTime) {
      where.createTime = {
        gte: filters.startTime
          ? new Date(`${filters.startTime} 00:00:00`)
          : undefined,
        lte: filters.endTime
          ? new Date(`${filters.endTime} 23:59:59`)
          : undefined,
      };
    }

    // 数据权限:仅可见范围内用户上传的文件
    const scope = await this.dataScopeService.resolveScope(userId);
    Object.assign(where, await this.dataScopeService.buildOwnerWhere(scope, 'uploaderId'));

    const [list, total] = await Promise.all([
      this.prisma.uploadFile.findMany({
        where,
        orderBy: { createTime: 'desc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.uploadFile.count({ where }),
    ]);

    return {
      code: 200,
      message: 'success',
      data: { list, total, pageNum, pageSize },
    };
  }

  /**
   * 删除文件（软删元数据 + 物理删磁盘文件）
   */
  async deleteFile(id: number) {
    const file = await this.prisma.uploadFile.findFirst({
      where: { id, deleteTime: null },
    });

    if (!file) {
      throw new NotFoundException('文件不存在');
    }

    const result = await this.prisma.uploadFile.updateMany({
      where: { id, deleteTime: null },
      data: { deleteTime: new Date() },
    });
    if (!result || result.count === 0) {
      throw new BadRequestException('删除文件失败');
    }

    // 物理删除磁盘文件（失败不阻断；仅允许删除上传根目录内的文件）
    try {
      const absPath = path.resolve(process.cwd(), file.path);
      if (!absPath.startsWith(UPLOAD_ROOT + path.sep)) {
        this.logger.warn(`[文件管理] 拒绝删除上传目录外的文件: ${file.path}`);
      } else if (fs.existsSync(absPath)) {
        fs.unlinkSync(absPath);
      }
    } catch (err) {
      this.logger.warn(
        `[文件管理] 物理删除文件失败: ${file.path}`,
        String(err),
      );
    }

    return {
      code: 200,
      message: '文件删除成功',
      data: null,
    };
  }

  /**
   * 登记文件元数据（合并完成后调用）
   */
  async registerFile(data: RegisterFileData) {
    await this.prisma.uploadFile.create({
      data: {
        md5: data.md5,
        originalName: data.originalName,
        filename: data.filename,
        path: data.path,
        mimeType: data.mimeType ?? null,
        size: data.size,
        category: data.category,
        uploaderId: data.uploaderId ?? null,
        uploaderName: data.uploaderName ?? null,
      },
    });

    return {
      code: 201,
      message: '文件上传成功',
      data: { fileUrl: data.path },
    };
  }

  /**
   * 按 md5 查询未删除的文件（供秒传检查）
   */
  async findByMd5(md5: string) {
    return this.prisma.uploadFile.findFirst({
      where: { md5, deleteTime: null },
    });
  }
}
