// 文件 md5 计算 Web Worker：分块读取文件计算 spark-md5，不阻塞主线程
/// <reference lib="webworker" />

import SparkMD5 from 'spark-md5';

const ctx = self as unknown as Worker;

ctx.onmessage = (e: MessageEvent<{ file: File; chunkSize: number }>) => {
  const { file, chunkSize } = e.data;
  const spark = new SparkMD5.ArrayBuffer();
  const total = Math.ceil(file.size / chunkSize);
  let current = 0;

  const fileReader = new FileReader();
  fileReader.onerror = () => {
    ctx.postMessage({ error: '文件读取失败' });
  };
  fileReader.onload = (ev: ProgressEvent<FileReader>) => {
    const result = ev.target?.result as ArrayBuffer;
    spark.append(result);
    current++;
    const percent = Math.round((current / total) * 100);
    ctx.postMessage({ percent });
    if (current < total) {
      loadNext();
    } else {
      ctx.postMessage({ md5: spark.end() });
    }
  };

  const loadNext = () => {
    const start = current * chunkSize;
    const slice = file.slice(start, start + chunkSize);
    fileReader.readAsArrayBuffer(slice);
  };

  loadNext();
};

export {};
