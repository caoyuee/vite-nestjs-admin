<template>
  <el-dialog v-model="dialogVisible" :title="notice?.title || '公告详情'" width="800px" top="50px">
    <div class="notice-meta">
      <el-tag v-if="notice?.isTop" type="danger" size="small">置顶</el-tag>
      <el-tag size="small" :type="notice?.type === 'info' ? 'info' : 'primary'">
        {{ notice?.type === 'info' ? '通知' : '公告' }}
      </el-tag>
      <span v-if="notice?.publisherName" class="meta-item">发布人：{{ notice.publisherName }}</span>
      <span v-if="notice?.publishTime" class="meta-item"
        >时间：{{ formatTime(notice.publishTime) }}</span
      >
    </div>
    <!-- eslint-disable-next-line vue/no-v-html -- 公告内容入库前经 sanitize-html 消毒 -->
    <div class="notice-content" v-html="notice?.content || ''"></div>
  </el-dialog>
</template>

<script setup lang="ts" name="NoticeDetailDialog">
import { ref } from 'vue';
import type { Notice } from '@/api/interface';

const dialogVisible = ref(false);
const notice = ref<Notice.NoticeItem | null>(null);

const openDialog = (row: Notice.NoticeItem) => {
  notice.value = row;
  dialogVisible.value = true;
};

const formatTime = (value: Date | string): string => {
  return new Date(value).toLocaleString('zh-CN');
};

defineExpose({
  openDialog,
});
</script>

<style scoped lang="scss">
.notice-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  .meta-item {
    font-size: 13px;
    color: #909399;
  }
}
.notice-content {
  max-height: 60vh;
  overflow-y: auto;
}
</style>
