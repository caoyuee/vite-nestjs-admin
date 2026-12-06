<template>
  <div class="home">
    <!-- 统计卡片 -->
    <el-row :gutter="16" class="stat-row">
      <el-col v-for="card in statCards" :key="card.label" :xs="12" :sm="8" :md="4">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-label">
            <el-icon :color="card.color"><component :is="card.icon" /></el-icon>
            <span>{{ card.label }}</span>
          </div>
          <div class="stat-value">{{ card.value }}</div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 登录趋势 -->
    <el-card shadow="never" class="trend-card">
      <template #header>
        <span class="section-title">近 7 天登录趋势</span>
      </template>
      <ECharts :option="trendOption" height="300px" />
    </el-card>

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
import { ref, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { User, Avatar, Bell, Connection, Key, Document, Timer } from '@element-plus/icons-vue';
import ECharts from '@/components/ECharts/index.vue';
import type { ECOption } from '@/components/ECharts/config';
import { getPublicNotices, getPublicNoticeDetail, getDashboardStats } from '@/api/modules/system';
import type { Notice, Dashboard } from '@/api/interface';
import NoticeDetailDialog from '@/views/system/noticeManage/components/NoticeDetailDialog.vue';
import { markNoticeRead } from '@/api/modules/system';

const notices = ref<Notice.NoticeItem[]>([]);
const total = ref(0);
const detailRef = ref<InstanceType<typeof NoticeDetailDialog> | null>(null);

const stats = ref<Dashboard.Stats>();

const statCards = computed(() => [
  { label: '用户总数', value: stats.value?.userTotal ?? '-', icon: User, color: '#409eff' },
  { label: '今日新增', value: stats.value?.userTodayNew ?? '-', icon: Avatar, color: '#67c23a' },
  { label: '公告总数', value: stats.value?.noticeTotal ?? '-', icon: Bell, color: '#e6a23c' },
  { label: '当前在线', value: stats.value?.onlineCount ?? '-', icon: Connection, color: '#f56c6c' },
  { label: '今日登录', value: stats.value?.loginToday ?? '-', icon: Key, color: '#909399' },
  { label: '今日操作', value: stats.value?.operLogToday ?? '-', icon: Document, color: '#b88230' },
  { label: '启用任务', value: stats.value?.taskActive ?? '-', icon: Timer, color: '#7c5cff' },
]);

// 登录趋势折线图配置
const trendOption = computed<ECOption>(() => {
  const trend = stats.value?.loginTrend ?? [];
  return {
    tooltip: { trigger: 'axis' },
    legend: { data: ['登录成功', '登录失败'] },
    grid: { left: 40, right: 24, top: 36, bottom: 28 },
    xAxis: { type: 'category', boundaryGap: false, data: trend.map((t) => t.date.slice(5)) },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      {
        name: '登录成功',
        type: 'line',
        smooth: true,
        data: trend.map((t) => t.success),
        itemStyle: { color: '#67c23a' },
        areaStyle: { opacity: 0.15 },
      },
      {
        name: '登录失败',
        type: 'line',
        smooth: true,
        data: trend.map((t) => t.fail),
        itemStyle: { color: '#f56c6c' },
      },
    ],
  };
});

// 发布时间格式化(24 小时内相对时间,其余绝对日期)
const formatTime = (time: string | Date | null | undefined) => {
  if (!time) return '--';
  const d = new Date(time);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000 && diff > 0) {
    const hours = Math.floor(diff / 3600000);
    if (hours < 1) return `${Math.max(1, Math.floor(diff / 60000))} 分钟前`;
    return `${hours} 小时前`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const loadStats = async () => {
  try {
    const result = await getDashboardStats();
    stats.value = result.data;
  } catch {
    // 统计加载失败不阻塞首页其余内容
  }
};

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
  // 标记已读(静默失败不阻塞浏览)
  markNoticeRead(item.id).catch(() => {});
  try {
    const detail = await getPublicNoticeDetail(item.id);
    detailRef.value?.openDialog(detail.data);
  } catch {
    // 详情加载失败不阻塞
  }
};

onMounted(() => {
  loadStats();
  loadNotices();
});
</script>

<style scoped lang="scss">
.home {
  .stat-row {
    margin-bottom: 16px;
  }
  .stat-card {
    margin-bottom: 16px;
    .stat-label {
      display: flex;
      align-items: center;
      gap: 6px;
      color: var(--el-text-color-secondary);
      font-size: 13px;
    }
    .stat-value {
      margin-top: 6px;
      font-size: 24px;
      font-weight: 600;
    }
  }
  .trend-card {
    margin-bottom: 16px;
  }
  .section-title {
    font-weight: 600;
  }
}
</style>
