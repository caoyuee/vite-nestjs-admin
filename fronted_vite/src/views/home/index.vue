<template>
  <div class="home">
    <div class="home-welcome card">
      <img class="home-bg" src="@/assets/images/welcome.png" alt="welcome" />
    </div>
    <div class="home-notice card">
      <div class="notice-header">
        <span class="notice-title">通知公告</span>
        <el-button v-if="notices.length < total" type="primary" link @click="loadMore"
          >查看更多</el-button
        >
      </div>
      <el-empty v-if="notices.length === 0" description="暂无公告" :image-size="80" />
      <ul v-else class="notice-list">
        <li v-for="item in notices" :key="item.id" class="notice-item" @click="openDetail(item)">
          <el-tag v-if="item.isTop" type="danger" size="small" class="top-tag">置顶</el-tag>
          <el-tag size="small" :type="item.type === 'info' ? 'info' : 'primary'" class="type-tag">
            {{ item.type === 'info' ? '通知' : '公告' }}
          </el-tag>
          <span class="notice-name">{{ item.title }}</span>
          <span class="notice-time">{{ formatTime(item.publishTime) }}</span>
        </li>
      </ul>
    </div>
    <NoticeDetailDialog ref="detailRef" />
  </div>
</template>

<script setup lang="ts" name="home">
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { getPublicNotices, getPublicNoticeDetail } from '@/api/modules/system';
import type { Notice } from '@/api/interface';
import NoticeDetailDialog from '@/views/system/noticeManage/components/NoticeDetailDialog.vue';

const notices = ref<Notice.NoticeItem[]>([]);
const total = ref(0);
const detailRef = ref<InstanceType<typeof NoticeDetailDialog> | null>(null);

const loadNotices = async () => {
  const result = await getPublicNotices({ pageNum: 1, pageSize: 5 });
  notices.value = result.data.list ?? [];
  total.value = result.data.total;
};

const loadMore = async () => {
  const result = await getPublicNotices({ pageNum: 1, pageSize: 50 });
  const list = result.data.list ?? [];
  total.value = result.data.total;
  ElMessage.info(`共 ${total.value} 条公告`);
  notices.value = list;
};

const openDetail = async (item: Notice.NoticeItem) => {
  try {
    const detail = await getPublicNoticeDetail(item.id);
    detailRef.value?.openDialog(detail.data);
  } catch {
    // 详情加载失败不阻塞
  }
};

const formatTime = (value?: Date | string | null): string => {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN');
};

onMounted(loadNotices);
</script>

<style scoped lang="scss">
@use './index.scss';
</style>
