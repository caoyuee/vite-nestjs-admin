<template>
  <el-dialog v-model="visible" title="批量导入用户" width="520px" :close-on-click-modal="false">
    <el-alert
      type="info"
      :closable="false"
      class="mb10"
      title="仅支持 .xlsx;必填:用户名/姓名/部门ID;任一行失败整体不入库"
    />
    <el-upload
      ref="uploadRef"
      v-model:file-list="fileList"
      drag
      :auto-upload="false"
      :limit="1"
      accept=".xlsx"
      :on-change="handleFileChange"
      :on-remove="() => (file = null)"
    >
      <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
      <div class="el-upload__text">拖拽文件到此处,或<em>点击选择</em></div>
    </el-upload>
    <el-button link type="primary" @click="handleDownloadTemplate">下载导入模板</el-button>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="loading" :disabled="!file" @click="handleImport"
        >导入</el-button
      >
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="ImportDialog">
import { ref } from 'vue';
import { ElMessage, type UploadFile, type UploadInstance, type UploadUserFile } from 'element-plus';
import { UploadFilled } from '@element-plus/icons-vue';
import { importUsers } from '@/api/modules/system';
import { PORT1 } from '@/api/config/servicePort';
import { exportExcel, excelFilename } from '@/utils/export-excel';

const emit = defineEmits<{ done: [] }>();
const visible = ref(false);
const loading = ref(false);
const file = ref<UploadFile | null>(null);
const uploadRef = ref<UploadInstance>();
const fileList = ref<UploadUserFile[]>([]);

const acceptParams = () => {
  file.value = null;
  fileList.value = [];
  uploadRef.value?.clearFiles();
  visible.value = true;
};

const handleFileChange = (uploadFile: UploadFile) => (file.value = uploadFile);

const handleDownloadTemplate = () =>
  exportExcel(excelFilename('用户导入模板'), PORT1 + '/users/import-template');

const handleImport = async () => {
  if (!file.value?.raw) return;
  const formData = new FormData();
  formData.append('file', file.value.raw);
  loading.value = true;
  try {
    const result = await importUsers(formData);
    ElMessage.success(result.message || '导入成功');
    visible.value = false;
    emit('done');
  } finally {
    loading.value = false;
  }
};

defineExpose({ acceptParams });
</script>

<style scoped>
.mb10 {
  margin-bottom: 10px;
}
</style>
