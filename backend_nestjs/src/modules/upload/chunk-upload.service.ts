/**
 * @file chunk-upload.service.ts
 * @description 切片上传服务 - 分片保存、断点续传查询、秒传检查、合并
 *
 * 【存储结构】
 * - 临时分片目录：resource/upload/temp/{md5}/{chunkIndex}
 * - 合并后文件：resource/upload/{categoryDir}/{filename}
 *   其中 categoryDir 用复数（images/videos/documents/other），
 *   登记到 upload_file.category 时用单数（image/video/document/other）
 */

import { BadRequestException, Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import type { JwtPayload } from '../../common/interfaces/response.interface';
import { UploadFileService } from './upload-file.service';

/** 上传根目录 */
const UPLOAD_ROOT = path.resolve(process.cwd(), 'resource/upload');
/** 临时分片目录 */
const TEMP_ROOT = path.join(UPLOAD_ROOT, 'temp');

/** 校验 md5 格式（32 位十六进制） */
const MD5_RE = /^[a-f0-9]{32}$/i;

/** 当前用户 */
type CurrentUser = Pick<JwtPayload, 'sub' | 'username'>;

/** 合并参数 */
export interface MergeChunkData {
  md5: string;
  originalName: string;
  totalChunks: number;
  mimeType?: string;
  user: CurrentUser;
}

/** MIME 类型 → 目录(复数) */
const MIME_TO_DIR: Record<string, string> = {
  'image/jpeg': 'images',
  'image/png': 'images',
  'image/gif': 'images',
  'image/webp': 'images',
  'image/svg+xml': 'images',
  'video/mp4': 'videos',
  'video/mpeg': 'videos',
  'video/quicktime': 'videos',
  'application/pdf': 'documents',
  'application/msword': 'documents',
  'text/plain': 'documents',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'documents',
};

/** MIME 类型 → 分类(单数,入库) */
const MIME_TO_CATEGORY: Record<string, string> = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/gif': 'image',
  'image/webp': 'image',
  'image/svg+xml': 'image',
  'video/mp4': 'video',
  'video/mpeg': 'video',
  'video/quicktime': 'video',
  'application/pdf': 'document',
  'application/msword': 'document',
  'text/plain': 'document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'document',
};

/**
 * 切片上传服务
 */
@Injectable()
export class ChunkUploadService {
  constructor(private readonly uploadFileService: UploadFileService) {}

  /**
   * 保存单个分片到临时目录
   */
  async saveChunk(
    md5: string,
    chunkIndex: number,
    totalChunks: number,
    file: Express.Multer.File,
  ) {
    if (!MD5_RE.test(md5)) {
      throw new BadRequestException('md5 参数不合法');
    }
    if (chunkIndex < 0 || totalChunks <= 0) {
      throw new BadRequestException('切片参数不合法');
    }
    if (chunkIndex >= totalChunks) {
      throw new BadRequestException('切片序号超出范围');
    }
    if (!file) {
      throw new BadRequestException('分片文件为空');
    }

    const chunkDir = path.join(TEMP_ROOT, md5);
    await fs.promises.mkdir(chunkDir, { recursive: true });

    const chunkPath = path.join(chunkDir, String(chunkIndex));
    await fs.promises.writeFile(chunkPath, file.buffer);

    return {
      code: 200,
      message: '分片上传成功',
      data: null,
    };
  }

  /**
   * 查询已传分片（断点续传）
   */
  async getUploadedChunks(md5: string, totalChunks: number) {
    if (!MD5_RE.test(md5)) {
      throw new BadRequestException('md5 参数不合法');
    }

    const chunkDir = path.join(TEMP_ROOT, md5);
    let chunkFiles: string[];
    try {
      chunkFiles = await fs.promises.readdir(chunkDir);
    } catch {
      return [];
    }

    const chunkFileSet = new Set(chunkFiles);
    const uploaded: number[] = [];
    for (let i = 0; i < totalChunks; i++) {
      if (chunkFileSet.has(String(i))) {
        uploaded.push(i);
      }
    }
    return uploaded;
  }

  /**
   * 秒传检查
   */
  async checkExists(md5: string) {
    if (!MD5_RE.test(md5)) {
      throw new BadRequestException('md5 参数不合法');
    }

    const file = await this.uploadFileService.findByMd5(md5);
    if (file) {
      return { exists: true, fileUrl: file.path };
    }
    return { exists: false };
  }

  /**
   * 合并分片并登记元数据
   */
  async mergeChunks(data: MergeChunkData) {
    const { md5, originalName, totalChunks, mimeType, user } = data;

    if (!MD5_RE.test(md5)) {
      throw new BadRequestException('md5 参数不合法');
    }
    if (!totalChunks || totalChunks <= 0) {
      throw new BadRequestException('总分片数不合法');
    }
    if (!originalName) {
      throw new BadRequestException('文件名不能为空');
    }

    const chunkDir = path.join(TEMP_ROOT, md5);

    // 校验分片齐全
    for (let i = 0; i < totalChunks; i++) {
      if (!fs.existsSync(path.join(chunkDir, String(i)))) {
        throw new BadRequestException(`分片 ${i} 缺失，无法合并`);
      }
    }

    const category = MIME_TO_CATEGORY[mimeType ?? ''] ?? 'other';
    const categoryDir = MIME_TO_DIR[mimeType ?? ''] ?? 'other';
    const targetDir = path.join(UPLOAD_ROOT, categoryDir);
    fs.mkdirSync(targetDir, { recursive: true });

    const safeName = originalName
      .replaceAll(' ', '_')
      .replace(/[`~!@#$%^&*()|\-=?;:'",<>{}\\/]/gi, '_')
      .slice(0, 400);
    const filename = `${Date.now()}${safeName}`;
    const targetPath = path.join(targetDir, filename);

    let streamError: Error | null = null;
    const writeStream = fs.createWriteStream(targetPath);
    writeStream.on('error', (err) => {
      streamError = err;
    });

    try {
      for (let i = 0; i < totalChunks; i++) {
        const chunkData = fs.readFileSync(path.join(chunkDir, String(i)));
        writeStream.write(chunkData);
      }
      await new Promise<void>((resolve, reject) => {
        writeStream.end((err?: Error | null) => {
          if (streamError) reject(streamError);
          else if (err) reject(err);
          else resolve();
        });
      });

      const stat = fs.statSync(targetPath);

      // 秒传竞态：若 md5 已存在则删除本次合并结果并返回已有
      const existing = await this.uploadFileService.findByMd5(md5);
      if (existing) {
        try {
          fs.unlinkSync(targetPath);
        } catch {
          // 忽略
        }
        try {
          fs.rmSync(chunkDir, { recursive: true, force: true });
        } catch {
          // 忽略
        }
        return {
          code: 200,
          message: '文件已存在',
          data: { fileUrl: existing.path },
        };
      }

      const relPath = path
        .join('resource', 'upload', categoryDir, filename)
        .replace(/\\/g, '/');
      const uploaderId = Number(user.sub);
      await this.uploadFileService.registerFile({
        md5,
        originalName,
        filename,
        path: relPath,
        mimeType,
        size: stat.size,
        category,
        uploaderId,
        uploaderName: user.username,
      });

      // 注册成功后清理临时目录
      try {
        fs.rmSync(chunkDir, { recursive: true, force: true });
      } catch {
        // 忽略
      }

      return {
        code: 201,
        message: '文件上传成功',
        data: { fileUrl: relPath },
      };
    } catch (err) {
      // 失败时清理半成品文件
      try {
        if (fs.existsSync(targetPath)) {
          fs.unlinkSync(targetPath);
        }
      } catch {
        // 忽略
      }
      throw err;
    } finally {
      // 确保流关闭
      try {
        writeStream.destroy();
      } catch {
        // 忽略
      }
    }
  }
}
