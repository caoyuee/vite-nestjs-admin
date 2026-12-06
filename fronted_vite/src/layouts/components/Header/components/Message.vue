<template>
  <div class="message">
    <el-popover placement="bottom" :width="310" trigger="click">
      <template #reference>
        <el-badge :value="unreadCount" :hidden="unreadCount === 0" :max="99" class="item">
          <i :class="'iconfont icon-xiaoxi'" class="toolBar-icon"></i>
        </el-badge>
      </template>
      <el-tabs v-model="activeName">
        <el-tab-pane :label="`通知(${unreadCount})`" name="first">
          <div v-if="notices.length === 0" class="message-empty">
            <img src="@/assets/images/notData.png" alt="notData" />
            <div>暂无通知</div>
          </div>
          <div v-else class="message-list">
            <div
v-for="notice in notices" :key="notice.id" class="message-item"
              @click="openNotice(notice)">
              <img src="@/assets/images/msg01.png" alt="" class="message-icon" />
              <div class="message-content">
                <span class="message-title">{{ notice.title }}</span>
                <span class="message-date">{{ formatTime(notice.publishTime) }}</span>
              </div>
            </div>
          </div>
        </el-tab-pane>
        <el-tab-pane label="消息(0)" name="second">
          <div class="message-empty">
            <img src="@/assets/images/notData.png" alt="notData" />
            <div>暂无消息</div>
          </div>
        </el-tab-pane>
        <el-tab-pane label="待办(0)" name="third">
          <div class="message-empty">
            <img src="@/assets/images/notData.png" alt="notData" />
            <div>暂无待办</div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-popover>
    <NoticeDetailDialog ref="noticeDetailRef" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElNotification } from 'element-plus';
import {
    getNoticeUnreadCount,
    markNoticeRead,
    getPublicNoticeDetail,
    getNoticeList,
  } from '@/api/modules/system';
import type { Notice } from '@/api/interface';
import NoticeDetailDialog from '@/views/system/noticeManage/components/NoticeDetailDialog.vue';

const activeName = ref('first');
const unreadCount = ref(0);
const notices = ref<Notice.NoticeItem[]>([]);
const noticeDetailRef = ref<InstanceType<typeof NoticeDetailDialog> | null>(null);

/** 拉取未读数与最新公告 */
const loadMessage = async () => {
  try {
    const [unreadRes, noticeRes] = await Promise.all([
      getNoticeUnreadCount(),
      getNoticeList({ pageNum: 1, pageSize: 5 } as Notice.QueryNotice),
    ]);
    unreadCount.value = unreadRes.data?.unreadCount ?? 0;
    notices.value = noticeRes.data.list;
  } catch {
    // 铃铛数据拉取失败不阻塞布局
  }
};

/** 格式化公告时间 */
const formatTime = (time?: string | Date | null) => {
  if (!time) return '';
  const text = typeof time === 'string' ? time : time.toISOString();
  return text.slice(0, 16).replace('T', ' ');
};

/** 点击公告:标记已读 + 打开详情弹窗 */
const openNotice = async (notice: Notice.NoticeItem) => {
  markNoticeRead(notice.id).catch(() => {});
  try {
    const detail = await getPublicNoticeDetail(notice.id);
    noticeDetailRef.value?.openDialog(detail.data);
    // 已读一条,角标减一
    unreadCount.value = Math.max(0, unreadCount.value - 1);
  } catch {
    ElNotification({ title: '提示', message: '公告详情加载失败', type: 'warning' });
  }
};

onMounted(loadMessage);
</script>

<style scoped lang="scss">
.message-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 260px;
  line-height: 45px;
}
.message-list {
  display: flex;
  flex-direction: column;
  max-height: 300px;
  overflow-y: auto;
  .message-item {
    display: flex;
    align-items: center;
    padding: 20px 0;
    border-bottom: 1px solid var(--el-border-color-light);
    cursor: pointer;
    &:hover {
      background: var(--el-fill-color-light);
    }
    &:last-child {
      border: none;
    }
    .message-icon {
      width: 40px;
      height: 40px;
      margin: 0 20px 0 5px;
    }
    .message-content {
      display: flex;
      flex-direction: column;
      .message-title {
        margin-bottom: 5px;
      }
      .message-date {
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }
    }
  }
}
</style>
