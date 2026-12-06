<template>
  <el-dialog
    v-model="dialogVisible"
    title="上传文件"
    width="520px"
    :close-on-click-modal="false"
    @closed="reset"
  >
    <el-upload
      ref="uploadRef"
      drag
      :auto-upload="false"
      :limit="1"
      accept="*"
      :on-change="handleChange"
    >
      <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
      <div class="el-upload__text">将文件拖到此处，或<em>点击选择文件</em></div>
    </el-upload>

    <div v-if="uploading" class="upload-progress">
      <el-progress :percentage="progress" :status="progress >= 100 ? 'success' : undefined" />
      <p v-if="instant" class="instant-tip">文件已存在，秒传成功</p>
    </div>

    <template #footer>
      <el-button @click="dialogVisible = false">取消</el-button>
      <el-button type="primary" :disabled="!selectedFile || uploading" @click="handleUpload">
        {{ uploading ? '上传中...' : '开始上传' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="UploadFileDialog">
import { ref } from 'vue';
import { ElMessage, type UploadInstance, type UploadProps } from 'element-plus';
import { UploadFilled } from '@element-plus/icons-vue';
import { uploadFileInChunks } from '@/utils/chunkUpload';

const dialogVisible = ref(false);
const selectedFile = ref<File | null>(null);
const uploading = ref(false);
const progress = ref(0);
const instant = ref(false);
const uploadRef = ref<UploadInstance>();

const emit = defineEmits<{ success: [] }>();

const openDialog = () => {
  dialogVisible.value = true;
};

const handleChange: UploadProps['onChange'] = (uploadFile) => {
  selectedFile.value = uploadFile.raw ?? null;
  progress.value = 0;
  instant.value = false;
};

const handleUpload = async () => {
  if (!selectedFile.value) {
    ElMessage.warning('请先选择文件');
    return;
  }
  uploading.value = true;
  try {
    const result = await uploadFileInChunks(selectedFile.value, {
      onProgress: (p) => {
        progress.value = p;
      },
    });
    instant.value = result.instant;
    ElMessage.success(result.instant ? '秒传成功' : '上传成功');
    emit('success');
    dialogVisible.value = false;
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '上传失败');
  } finally {
    uploading.value = false;
  }
};

const reset = () => {
  selectedFile.value = null;
  progress.value = 0;
  instant.value = false;
  uploadRef.value?.clearFiles();
};

defineExpose({ openDialog });
</script>

<style scoped lang="scss">
.upload-progress {
  margin-top: 16px;

  .instant-tip {
    margin-top: 8px;
    font-size: 13px;
    color: var(--el-color-success);
  }
}
</style>
