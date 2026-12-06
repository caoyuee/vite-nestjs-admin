import http from '@/api';

/**
 * 通用 Excel 导出:POST 下载 blob 并触发浏览器保存
 *
 * 后端导出接口返回二进制流(Content-Disposition 附件),
 * 前端用 http.download(responseType: blob) 接收后转 Blob 保存。
 */
export async function exportExcel(filename: string, url: string, params?: object) {
  const data = await http.download(url, params);
  const blob = new Blob([data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** 生成导出文件名:名称_YYYYMMDD.xlsx */
export const excelFilename = (name: string) =>
  `${name}_${new Date().toISOString().slice(0, 10).replaceAll('-', '')}.xlsx`;
