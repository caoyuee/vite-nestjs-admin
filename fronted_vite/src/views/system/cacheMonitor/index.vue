<template>
  <div class="monitor-page">
    <!-- 顶部操作栏 -->
    <div class="monitor-header card">
      <div class="monitor-title">缓存监控</div>
      <div class="monitor-actions">
        <el-button type="primary" :icon="Refresh" :loading="loading" @click="loadInfo"
          >刷新</el-button
        >
      </div>
    </div>

    <!-- Redis 信息 -->
    <div class="monitor-section">
      <div class="section-title">Redis 信息</div>
      <div class="metric-grid">
        <div class="metric-card card">
          <div class="metric-label">Redis 版本</div>
          <div class="metric-value">{{ cacheInfo?.redisVersion || '--' }}</div>
        </div>
        <div class="metric-card card">
          <div class="metric-label">连接客户端</div>
          <div class="metric-value">{{ cacheInfo?.connectedClients ?? '--' }}</div>
        </div>
        <div class="metric-card card">
          <div class="metric-label">内存使用</div>
          <div class="metric-value">{{ cacheInfo?.usedMemory || '--' }}</div>
          <div class="metric-detail">
            峰值 {{ cacheInfo?.usedMemoryPeak || '--' }} / 上限
            {{ cacheInfo?.maxMemory || '无限制' }}
          </div>
        </div>
        <div class="metric-card card">
          <div class="metric-label">key 总数</div>
          <div class="metric-value">{{ cacheInfo?.dbSize ?? '--' }}</div>
          <div class="metric-detail">
            命中 {{ cacheInfo?.keyspaceHits ?? 0 }} / 未命中 {{ cacheInfo?.keyspaceMisses ?? 0 }}
          </div>
        </div>
        <div class="metric-card card">
          <div class="metric-label">命中率</div>
          <el-progress
            type="dashboard"
            :percentage="cacheInfo?.hitRate ?? 0"
            :color="getUsageColor"
          />
        </div>
      </div>
    </div>

    <!-- 业务前缀分组 -->
    <div class="monitor-section">
      <div class="section-title">业务缓存</div>
      <el-table :data="cacheInfo?.prefixes ?? []" border class="card">
        <el-table-column prop="prefix" label="缓存前缀" />
        <el-table-column prop="count" label="key 数量" width="120" />
        <el-table-column label="操作" width="120">
          <template #default="scope">
            <el-button type="primary" link @click="openKeys(scope.row.prefix)">查看 keys</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- key 列表弹窗 -->
    <el-dialog v-model="keysVisible" :title="`缓存 keys - ${activePrefix}`" width="760px">
      <el-table v-loading="keysLoading" :data="keyList" border>
        <el-table-column prop="key" label="key" min-width="200" show-overflow-tooltip />
        <el-table-column prop="type" label="类型" width="90" />
        <el-table-column label="TTL(秒)" width="100">
          <template #default="scope">{{ scope.row.ttl === -1 ? '永久' : scope.row.ttl }}</template>
        </el-table-column>
        <el-table-column prop="value" label="值预览" min-width="200" show-overflow-tooltip />
        <el-table-column label="操作" width="90" fixed="right">
          <template #default="scope">
            <el-button
              v-auth="'system:cache:delete'"
              type="danger"
              link
              :icon="Delete"
              @click="handleDeleteKey(scope.row.key)"
              >删除</el-button
            >
          </template>
        </el-table-column>
      </el-table>
      <el-pagination
        layout="prev, pager, next"
        :total="keyTotal"
        :current-page="keyPageNum"
        :page-size="keyPageSize"
        @current-change="handlePageChange"
      />
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="cacheMonitor">
import { onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Refresh, Delete } from '@element-plus/icons-vue';
import { getCacheInfo, getCacheKeys, deleteCacheKey } from '@/api/modules/system';
import type { Cache } from '@/api/interface';

const loading = ref(false);
const cacheInfo = ref<Cache.CacheInfo>();

const getUsageColor = (percentage: number) => {
  if (percentage < 60) return '#67c23a';
  if (percentage < 85) return '#e6a23c';
  return '#f56c6c';
};

const loadInfo = async () => {
  loading.value = true;
  try {
    const result = await getCacheInfo();
    cacheInfo.value = result.data;
  } finally {
    loading.value = false;
  }
};

// key 列表弹窗
const keysVisible = ref(false);
const keysLoading = ref(false);
const activePrefix = ref('');
const keyList = ref<Cache.CacheKeyItem[]>([]);
const keyTotal = ref(0);
const keyPageNum = ref(1);
const keyPageSize = 10;

const loadKeys = async () => {
  keysLoading.value = true;
  try {
    const result = await getCacheKeys({
      prefix: activePrefix.value,
      pageNum: keyPageNum.value,
      pageSize: keyPageSize,
    });
    keyList.value = result.data.list;
    keyTotal.value = result.data.total;
  } finally {
    keysLoading.value = false;
  }
};

const openKeys = (prefix: string) => {
  activePrefix.value = prefix;
  keyPageNum.value = 1;
  keysVisible.value = true;
  loadKeys();
};

const handlePageChange = (page: number) => {
  keyPageNum.value = page;
  loadKeys();
};

const handleDeleteKey = async (key: string) => {
  await ElMessageBox.confirm(`确认删除缓存 key：${key}？`, '警告', { type: 'warning' });
  await deleteCacheKey(key);
  ElMessage.success('删除成功');
  loadKeys();
  loadInfo();
};

onMounted(loadInfo);
</script>

<style scoped>
.monitor-page {
  padding: 16px;
}
.monitor-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  margin-bottom: 16px;
}
.monitor-title {
  font-size: 18px;
  font-weight: 600;
}
.monitor-section {
  margin-bottom: 16px;
}
.section-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 12px;
}
.metric-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}
.metric-card {
  padding: 16px;
  text-align: center;
}
.metric-label {
  color: var(--el-text-color-secondary);
  margin-bottom: 8px;
}
.metric-value {
  font-size: 22px;
  font-weight: 600;
}
.metric-detail {
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.card {
  background: var(--el-bg-color);
  border-radius: 6px;
}
</style>
