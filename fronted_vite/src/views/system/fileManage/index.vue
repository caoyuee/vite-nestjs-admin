<template>
  <div class="table-box">
    <ProTable
      ref="proTable"
      title="文件管理"
      row-key="id"
      :columns="columns"
      :request-api="getTableList"
      :pagination="true"
    >
      <template #tableHeader>
        <el-button type="primary" :icon="UploadFilled" @click="openUpload">上传文件</el-button>
        <el-button
          v-auth="'system:file:export'"
          type="warning"
          :icon="Download"
          @click="handleExport"
          >导出</el-button
        >
      </template>
      <template #preview="scope">
        <el-image
          v-if="isImage(scope.row.mimeType)"
          :src="getFileUrl(scope.row.path)"
          :preview-src-list="[getFileUrl(scope.row.path)]"
          preview-teleported
          fit="cover"
          style="width: 48px; height: 48px; border-radius: 4px; cursor: pointer"
        />
        <el-icon v-else-if="isVideo(scope.row.mimeType)" :size="40" color="#e6a23c"
          ><VideoPlay
        /></el-icon>
        <el-icon v-else :size="40" color="#909399"><Document /></el-icon>
      </template>
      <template #category="scope">
        <el-tag size="small" :type="getCategoryType(scope.row.category)">
          {{ getCategoryText(scope.row.category) }}
        </el-tag>
      </template>
      <template #size="scope">
        <span>{{ formatSize(scope.row.size) }}</span>
      </template>
      <template #operation="scope">
        <el-button type="primary" link :icon="View" @click="handlePreview(scope.row)"
          >预览</el-button
        >
        <el-button type="primary" link :icon="Download" @click="handleDownload(scope.row)"
          >下载</el-button
        >
        <el-button
          v-auth="'system:file:delete'"
          type="primary"
          link
          :icon="Delete"
          @click="handleDelete(scope.row)"
          >删除</el-button
        >
      </template>
    </ProTable>
    <UploadFileDialog ref="uploadDialogRef" @success="handleUploadSuccess" />
    <el-dialog
      v-model="previewVisible"
      :title="previewFile?.originalName || '预览'"
      width="720px"
      top="40px"
    >
      <el-image
        v-if="previewFile && isImage(previewFile.mimeType)"
        :src="getFileUrl(previewFile.path)"
        style="width: 100%"
        fit="contain"
      />
      <video
        v-else-if="previewFile && isVideo(previewFile.mimeType)"
        :src="getFileUrl(previewFile.path)"
        controls
        style="width: 100%"
      />
      <div v-else>该文件类型暂不支持页内预览，请下载查看</div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="fileManage">
import { ref } from 'vue';
import { Delete, Download, Document, UploadFilled, VideoPlay, View } from '@element-plus/icons-vue';
import ProTable from '@/components/ProTable/index.vue';
import { getFileList, delFile } from '@/api/modules/system';
import { PORT1 } from '@/api/config/servicePort';
import { exportExcel, excelFilename } from '@/utils/export-excel';
import { useHandleData } from '@/hooks/useHandleData';
import { getStaticFileUrl } from '@/utils/index';
import type { Upload } from '@/api/interface';
import type { ProTableInstance, ColumnProps, SearchParam } from '@/components/ProTable/interface';
import UploadFileDialog from '@/views/system/fileManage/components/UploadFileDialog.vue';

interface FileItem {
  id: number;
  originalName: string;
  path: string;
  mimeType?: string;
  size: number;
  category: string;
  uploaderName?: string;
  createTime?: string;
}

const proTable = ref<ProTableInstance>();
const uploadDialogRef = ref<InstanceType<typeof UploadFileDialog> | null>(null);

const isImage = (mime?: string) => !!mime?.startsWith('image/');
const isVideo = (mime?: string) => !!mime?.startsWith('video/');

const getFileUrl = (path: string) => getStaticFileUrl(path);

const formatSize = (size: number) => {
  if (size < 1024) return `${size}B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`;
  return `${(size / 1024 / 1024).toFixed(1)}MB`;
};

const getCategoryText = (category: string) => {
  const map: Record<string, string> = {
    image: '图片',
    document: '文档',
    video: '视频',
    other: '其他',
  };
  return map[category] ?? category;
};

const getCategoryType = (category: string): 'primary' | 'success' | 'warning' | 'info' => {
  const map: Record<string, 'primary' | 'success' | 'warning' | 'info'> = {
    image: 'success',
    document: 'primary',
    video: 'warning',
    other: 'info',
  };
  return map[category] ?? 'info';
};

const getTableList = (params: SearchParam) => {
  const newParams = { ...params };
  // ProTable 日期范围搜索会以列 prop（createTime）作为 key 提交数组，转换为后端的 startTime/endTime
  const timeParam = newParams.createTime ?? newParams.timestamp ?? newParams.time;
  if (timeParam && Array.isArray(timeParam)) {
    const [startTime, endTime] = timeParam;
    newParams.startTime = startTime;
    newParams.endTime = endTime;
  }
  delete newParams.createTime;
  delete newParams.timestamp;
  delete newParams.time;
  return getFileList(newParams as Upload.QueryFile);
};

const columns: ColumnProps<FileItem>[] = [
  { prop: 'id', label: 'ID', width: 70 },
  { prop: 'preview', label: '预览', width: 70 },
  { prop: 'originalName', label: '文件名', minWidth: 220, search: { el: 'input' } },
  {
    prop: 'category',
    label: '类型',
    width: 90,
    search: { el: 'select', props: { placeholder: '请选择类型' } },
    enum: [
      { label: '图片', value: 'image' },
      { label: '文档', value: 'document' },
      { label: '视频', value: 'video' },
      { label: '其他', value: 'other' },
    ],
  },
  { prop: 'size', label: '大小', width: 100 },
  { prop: 'uploaderName', label: '上传人', width: 110, search: { el: 'input' } },
  {
    prop: 'createTime',
    label: '上传时间',
    width: 170,
    search: {
      el: 'date-picker',
      props: {
        type: 'daterange',
        valueFormat: 'YYYY-MM-DD',
        startPlaceholder: '开始',
        endPlaceholder: '结束',
      },
    },
  },
  { prop: 'operation', label: '操作', width: 200, fixed: 'right' },
];

const openUpload = () => {
  uploadDialogRef.value?.openDialog();
};

const previewVisible = ref(false);
const previewFile = ref<FileItem | null>(null);

const handlePreview = (row: FileItem) => {
  previewFile.value = row;
  previewVisible.value = true;
};

const handleDownload = (row: FileItem) => {
  window.open(getFileUrl(row.path), '_blank');
};

const handleUploadSuccess = () => {
  proTable.value?.getTableList?.();
};

const handleDelete = async (row: FileItem) => {
  await useHandleData(delFile, row.id, `删除【${row.originalName}】文件`);
  proTable.value?.getTableList?.();
};

// 导出列表(携带当前搜索参数,后端遵循数据权限)
const handleExport = () =>
  exportExcel(excelFilename('文件记录'), PORT1 + '/files/export', proTable.value?.searchParam);
</script>
