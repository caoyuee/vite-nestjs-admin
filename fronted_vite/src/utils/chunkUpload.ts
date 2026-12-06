/**
 * @file chunkUpload.ts
 * @description 切片上传工具 - web-worker 算 md5、切片、断点续传、秒传
 *
 * 流程：
 * 1. web-worker 用 spark-md5 计算整个文件 md5（不阻塞主线程）
 * 2. checkExists 秒传检查：命中直接返回
 * 3. getChunkStatus 断点续传查询已传分片
 * 4. 2MB 切片、3 并发上传缺失分片
 * 5. mergeChunk 合并并登记
 */
import { uploadChunk, getChunkStatus, checkFileExists, mergeChunk } from '@/api/modules/upload';

/** 分片大小 2MB */
export const CHUNK_SIZE = 2 * 1024 * 1024;
/** 并发数 3 */
export const CONCURRENCY = 3;

export interface UploadOptions {
  onProgress?: (percent: number) => void;
}

export interface UploadResult {
  fileUrl: string;
  instant: boolean; // 是否秒传命中
}

/**
 * 在 Web Worker 中计算文件 md5
 */
export function computeFileMd5(file: File): Promise<{ md5: string; percent: number }> {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('文件为空'));
      return;
    }
    const worker = new Worker(new URL('./chunkUpload.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (e: MessageEvent) => {
      const data = e.data;
      if (data.error) {
        worker.terminate();
        reject(new Error(data.error));
      } else if (data.md5) {
        worker.terminate();
        resolve({ md5: data.md5, percent: 100 });
      }
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(err);
    };
    worker.postMessage({ file, chunkSize: 2 * 1024 * 1024 });
  });
}

/**
 * 切片上传主流程（秒传 + 断点续传 + 并发）
 */
export async function uploadFileInChunks(
  file: File,
  options: UploadOptions = {},
): Promise<UploadResult> {
  const onProgress = options.onProgress;

  // 1. 计算 md5
  const { md5 } = await computeFileMd5(file);

  // 2. 秒传检查
  const check = await checkFileExists(md5);
  if (check.data.exists) {
    onProgress?.(100);
    return { fileUrl: check.data.fileUrl as string, instant: true };
  }

  // 3. 切片
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  const chunks: { index: number; blob: Blob }[] = [];
  for (let i = 0; i < totalChunks; i++) {
    chunks.push({
      index: i,
      blob: file.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
    });
  }

  // 4. 断点续传：查询已传分片
  const status = await getChunkStatus(md5, totalChunks);
  const uploaded = new Set<number>(status.data.uploadedChunks ?? []);
  const pending = chunks.filter((c) => !uploaded.has(c.index));

  // 5. 并发上传缺失分片
  let doneCount = uploaded.size;
  const queue = [...pending];
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length > 0) {
      const chunk = queue.shift()!;
      const formData = new FormData();
      formData.append('chunk', chunk.blob, file.name);
      await uploadChunk(formData, { md5, chunkIndex: chunk.index, totalChunks });
      doneCount++;
      onProgress?.(Math.round((doneCount / totalChunks) * 100));
    }
  });
  await Promise.all(workers);

  // 6. 合并
  const merge = await mergeChunk({
    md5,
    originalName: file.name,
    totalChunks,
    mimeType: file.type || undefined,
  });
  onProgress?.(100);
  return { fileUrl: merge.data.fileUrl as string, instant: false };
}
