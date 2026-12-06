import type { Upload } from '@/api/interface/index';
import { PORT2 } from '@/api/config/servicePort';
import http from '@/api';

/**
 * @name 文件上传模块
 */
// 图片上传
export const uploadImg = (params: FormData) => {
  return http.post<Upload.ResFileUrl>(PORT2 + `/images/avatar`, params, { cancel: false });
};

// 视频上传
export const uploadVideo = (params: FormData) => {
  return http.post<Upload.ResFileUrl>(PORT2 + `/files/video`, params, { cancel: false });
};

// 切片上传：上传单个分片（query 传 md5/chunkIndex/totalChunks，body 为 FormData 的 chunk 字段）
export const uploadChunk = (
  formData: FormData,
  query: { md5: string; chunkIndex: number; totalChunks: number },
) => {
  const qs = new URLSearchParams({
    md5: query.md5,
    chunkIndex: String(query.chunkIndex),
    totalChunks: String(query.totalChunks),
  }).toString();
  return http.post<void>(PORT2 + `/chunk?${qs}`, formData, { cancel: false, loading: false });
};

// 查询已传分片（断点续传）
export const getChunkStatus = (md5: string, totalChunks: number) => {
  return http.get<{ uploadedChunks: number[] }>(PORT2 + `/chunk/status`, { md5, totalChunks });
};

// 秒传检查
export const checkFileExists = (md5: string) => {
  return http.get<{ exists: boolean; fileUrl?: string }>(PORT2 + `/chunk/check`, { md5 });
};

// 合并分片
export const mergeChunk = (data: {
  md5: string;
  originalName: string;
  totalChunks: number;
  mimeType?: string;
}) => {
  return http.post<{ fileUrl: string }>(PORT2 + `/chunk/merge`, data);
};
