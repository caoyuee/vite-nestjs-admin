<template>
  <div class="monitor-page">
    <!-- 顶部操作栏 -->
    <div class="monitor-header card">
      <div class="monitor-title">系统监控</div>
      <div class="monitor-actions">
        <span v-if="lastRefresh" class="refresh-time">上次刷新：{{ lastRefresh }}</span>
        <el-button type="primary" :icon="Refresh" :loading="loading" @click="loadAll"
          >刷新</el-button
        >
      </div>
    </div>

    <!-- 服务器状态 -->
    <div class="monitor-section">
      <div class="section-title">服务器状态</div>
      <div class="metric-grid">
        <div class="metric-card card">
          <div class="metric-label">CPU 使用率</div>
          <el-progress
            type="dashboard"
            :percentage="serverInfo?.cpu.usage ?? 0"
            :color="getUsageColor"
          />
        </div>
        <div class="metric-card card">
          <div class="metric-label">内存使用率</div>
          <el-progress
            type="dashboard"
            :percentage="serverInfo?.memory.usage ?? 0"
            :color="getUsageColor"
          />
          <div class="metric-detail">
            {{ formatGB(serverInfo?.memory.used) }} / {{ formatGB(serverInfo?.memory.total) }} GB
          </div>
        </div>
        <div class="metric-card card">
          <div class="metric-label">磁盘使用率</div>
          <el-progress
            type="dashboard"
            :percentage="serverInfo?.disk.usage ?? 0"
            :color="getUsageColor"
          />
          <div class="metric-detail">
            {{ formatGB(serverInfo?.disk.used) }} / {{ formatGB(serverInfo?.disk.total) }} GB
          </div>
        </div>
      </div>

      <el-descriptions :column="2" border class="info-block">
        <el-descriptions-item label="操作系统">{{ serverInfo?.platform }}</el-descriptions-item>
        <el-descriptions-item label="架构">{{ serverInfo?.arch }}</el-descriptions-item>
        <el-descriptions-item label="主机名">{{ serverInfo?.hostname }}</el-descriptions-item>
        <el-descriptions-item label="运行时长">{{
          formatUptime(serverInfo?.uptime)
        }}</el-descriptions-item>
        <el-descriptions-item label="负载(1/5/15分钟)" :span="2">
          {{ (serverInfo?.loadAvg || []).join(' / ') }}
        </el-descriptions-item>
      </el-descriptions>
    </div>

    <!-- 应用信息 -->
    <div class="monitor-section">
      <div class="section-title">应用信息</div>
      <el-descriptions :column="2" border class="info-block">
        <el-descriptions-item label="应用名称">{{ appInfo?.name }}</el-descriptions-item>
        <el-descriptions-item label="应用版本">{{ appInfo?.version }}</el-descriptions-item>
        <el-descriptions-item label="Node 版本">{{ appInfo?.nodeVersion }}</el-descriptions-item>
        <el-descriptions-item label="运行环境">{{ appInfo?.env }}</el-descriptions-item>
        <el-descriptions-item label="服务端口">{{ appInfo?.port }}</el-descriptions-item>
        <el-descriptions-item label="数据库"
          >{{ appInfo?.dbType }} {{ appInfo?.dbVersion }}</el-descriptions-item
        >
        <el-descriptions-item label="启动时间">{{ appInfo?.startTime }}</el-descriptions-item>
        <el-descriptions-item label="运行时长">{{ appInfo?.runtimeText }}</el-descriptions-item>
      </el-descriptions>
    </div>
  </div>
</template>

<script setup lang="ts" name="monitor">
import { ref, onMounted } from 'vue';
import { Refresh } from '@element-plus/icons-vue';
import { getServerInfo, getAppInfo } from '@/api/modules/system';
import type { Monitor } from '@/api/interface';

const serverInfo = ref<Monitor.ServerInfo | null>(null);
const appInfo = ref<Monitor.AppInfo | null>(null);
const loading = ref(false);
const lastRefresh = ref('');

const loadAll = async () => {
  loading.value = true;
  try {
    const [server, app] = await Promise.all([getServerInfo(), getAppInfo()]);
    serverInfo.value = server.data;
    appInfo.value = app.data;
    lastRefresh.value = new Date().toLocaleTimeString('zh-CN');
  } catch {
    // 拦截器已提示错误
  } finally {
    loading.value = false;
  }
};

const getUsageColor = (percentage: number) => {
  if (percentage < 60) return '#67c23a';
  if (percentage < 85) return '#e6a23c';
  return '#f56c6c';
};

const formatGB = (val?: number) => (val ?? 0).toFixed(2);

const formatUptime = (seconds?: number) => {
  if (seconds == null) return '-';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return [d && `${d}天`, h && `${h}时`, m && `${m}分`, `${s}秒`].filter(Boolean).join(' ');
};

onMounted(loadAll);
</script>

<style scoped lang="scss">
.monitor-page {
  display: flex;
  flex-direction: column;
  gap: 16px;

  .monitor-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px;

    .monitor-title {
      font-size: 16px;
      font-weight: 600;
    }

    .monitor-actions {
      display: flex;
      align-items: center;
      gap: 12px;

      .refresh-time {
        font-size: 13px;
        color: var(--el-text-color-secondary);
      }
    }
  }

  .monitor-section {
    .section-title {
      font-size: 15px;
      font-weight: 600;
      margin-bottom: 12px;
    }

    .metric-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 16px;

      .metric-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        padding: 20px;

        .metric-label {
          font-size: 14px;
          color: var(--el-text-color-secondary);
        }

        .metric-detail {
          font-size: 13px;
          color: var(--el-text-color-secondary);
        }
      }
    }

    .info-block {
      padding: 16px;
    }
  }
}
</style>
