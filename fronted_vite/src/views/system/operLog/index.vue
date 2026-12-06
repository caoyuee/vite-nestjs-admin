<template>
  <div class="table-box">
    <ProTable
      ref="proTable"
      title="操作日志"
      :columns="columns"
      :request-api="getTableList"
      :pagination="true"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-button
          v-auth="'system:operlog:clear'"
          type="danger"
          :icon="Delete"
          plain
          @click="handleClearLogs"
        >
          清空操作日志
        </el-button>
        <el-button type="primary" :icon="Refresh" plain @click="handleRefresh"> 刷新 </el-button>
        <el-button
          v-auth="'system:operlog:export'"
          type="warning"
          :icon="Download"
          @click="handleExport"
          >导出</el-button
        >
      </template>

      <!-- 请求方法 -->
      <template #method="scope">
        <el-tag size="small" :type="getMethodType(scope.row.method)">
          {{ scope.row.method }}
        </el-tag>
      </template>

      <!-- 操作状态 -->
      <template #status="scope">
        <el-tag :type="scope.row.status ? 'success' : 'danger'" size="small">
          {{ scope.row.status ? '成功' : '失败' }}
        </el-tag>
      </template>

      <!-- 请求参数 -->
      <template #params="scope">
        <el-tooltip
          :content="formatParams(scope.row.params)"
          placement="top"
          :show-after="500"
          :hide-after="200"
        >
          <span class="log-params">{{ formatParams(scope.row.params) }}</span>
        </el-tooltip>
      </template>

      <!-- 详情操作 -->
      <template #operation="scope">
        <el-button type="primary" link size="small" @click="handleDetail(scope.row)">
          详情
        </el-button>
      </template>

      <!-- 详情弹窗 -->
      <el-dialog v-model="detailVisible" title="操作日志详情" width="640px">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="操作模块">{{ detailRow.module }}</el-descriptions-item>
          <el-descriptions-item label="操作人">{{
            detailRow.username ?? '-'
          }}</el-descriptions-item>
          <el-descriptions-item label="请求方法">
            <el-tag size="small" :type="getMethodType(detailRow.method)">{{
              detailRow.method
            }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag size="small" :type="detailRow.status ? 'success' : 'danger'">
              {{ detailRow.status ? '成功' : '失败' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="请求 URL" :span="2">
            {{ detailRow.url }}
          </el-descriptions-item>
          <el-descriptions-item label="操作 IP">{{ detailRow.ip ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="耗时">
            {{ detailRow.duration != null ? detailRow.duration + 'ms' : '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="操作时间" :span="2">
            {{ detailRow.createTime }}
          </el-descriptions-item>
          <el-descriptions-item label="响应信息" :span="2">
            {{ detailRow.message ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="请求参数" :span="2">
            <pre class="log-params-pre">{{ formatParams(detailRow.params) }}</pre>
          </el-descriptions-item>
        </el-descriptions>
      </el-dialog>

      <!-- 耗时 -->
      <template #duration="scope">
        <span
          v-if="scope.row.duration != null"
          :class="{ 'duration-warning': scope.row.duration > 1000 }"
        >
          {{ scope.row.duration }}ms
        </span>
        <span v-else>-</span>
      </template>
    </ProTable>
  </div>
</template>

<script setup lang="ts" name="operLog">
import { ref } from 'vue';
import { Delete, Refresh, Download } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import ProTable from '@/components/ProTable/index.vue';
import type { ProTableInstance, ColumnProps, SearchParam } from '@/components/ProTable/interface';
import { getOperationLogs, clearOperationLogs } from '@/api/modules/system';
import { PORT1 } from '@/api/config/servicePort';
import { exportExcel, excelFilename } from '@/utils/export-excel';
import type { System } from '@/api/interface/index';

const proTable = ref<ProTableInstance>();

/**
 * 获取表格数据
 * @param params 请求参数
 */
const getTableList = (params: SearchParam) => {
  const newParams = { ...params };
  const timeParam = newParams.timestamp || newParams.time;
  if (timeParam && Array.isArray(timeParam)) {
    const [startTime, endTime] = timeParam;
    newParams.startTime = startTime;
    newParams.endTime = endTime;
  }
  delete newParams.timestamp;
  delete newParams.time;
  return getOperationLogs(newParams as System.OperationLogParams);
};

/**
 * 刷新列表
 */
const handleRefresh = () => {
  proTable.value?.getTableList();
  ElMessage.success('刷新成功');
};

/**
 * 清空操作日志
 */
const handleClearLogs = async () => {
  try {
    await ElMessageBox.confirm('确定要清空所有操作日志吗？此操作不可恢复！', '温馨提醒', {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    });
    await clearOperationLogs();
    ElMessage.success('清空成功');
    proTable.value?.getTableList();
  } catch (error: unknown) {
    if (error !== 'cancel') {
      ElMessage.error(error instanceof Error ? error.message : '清空操作日志失败');
    }
  }
};

/**
 * 格式化请求参数（JSON 美化）
 */
// 详情弹窗状态与当前行
const detailVisible = ref(false);
const detailRow = ref<System.OperationLogItem>({} as System.OperationLogItem);
const handleDetail = (row: System.OperationLogItem) => {
  detailRow.value = row;
  detailVisible.value = true;
};

const formatParams = (params: unknown): string => {
  if (params == null) return '-';
  try {
    return typeof params === 'string' ? params : JSON.stringify(params);
  } catch {
    return String(params);
  }
};

// 请求方法对应的 Tag 类型映射
const methodTypeMap: Record<string, 'success' | 'primary' | 'warning' | 'danger' | 'info'> = {
  GET: 'success',
  POST: 'primary',
  PUT: 'warning',
  DELETE: 'danger',
  PATCH: 'info',
};

/**
 * 获取请求方法对应的 Tag 类型
 */
const getMethodType = (method: string): 'success' | 'primary' | 'warning' | 'danger' | 'info' => {
  return methodTypeMap[method?.toUpperCase()] || 'info';
};

// 表格配置项
const columns: ColumnProps[] = [
  { type: 'index', label: '序号', width: 70 },
  {
    prop: 'module',
    label: '操作模块',
    minWidth: 120,
    search: { el: 'input', props: { placeholder: '请输入操作模块' } },
  },
  {
    prop: 'paramsText',
    label: '参数搜索',
    minWidth: 120,
    search: {
      el: 'input',
      props: { placeholder: '搜索请求参数包含的文本' },
      key: 'paramsText',
      order: 4,
    },
  },
  {
    prop: 'durationMin',
    label: '耗时下限(ms)',
    minWidth: 120,
    search: {
      el: 'input-number',
      props: { placeholder: '耗时下限(ms)', min: 0, controlsPosition: 'right' },
      key: 'durationMin',
      order: 5,
    },
  },
  {
    prop: 'durationMax',
    label: '耗时上限(ms)',
    minWidth: 120,
    search: {
      el: 'input-number',
      props: { placeholder: '耗时上限(ms)', min: 0, controlsPosition: 'right' },
      key: 'durationMax',
      order: 6,
    },
  },
  {
    prop: 'username',
    label: '操作人',
    minWidth: 110,
    search: { el: 'input', props: { placeholder: '请输入用户名' } },
    render: (scope) => scope.row.username || '-',
  },
  {
    prop: 'method',
    label: '请求方式',
    width: 100,
  },
  {
    prop: 'url',
    label: '请求地址',
    minWidth: 220,
    showOverflowTooltip: true,
  },
  {
    prop: 'params',
    label: '请求参数',
    minWidth: 180,
  },
  {
    prop: 'status',
    label: '操作状态',
    width: 110,
    search: {
      el: 'select',
      props: { placeholder: '请选择状态' },
    },
    enum: [
      { label: '成功', value: true },
      { label: '失败', value: false },
    ],
  },
  {
    prop: 'ip',
    label: '操作IP',
    width: 130,
  },
  {
    prop: 'duration',
    label: '耗时',
    width: 100,
    sortable: true,
  },
  {
    prop: 'createTime',
    label: '操作时间',
    width: 200,
    search: {
      el: 'date-picker',
      span: 2,
      props: {
        type: 'daterange',
        startPlaceholder: '开始日期',
        endPlaceholder: '结束日期',
        valueFormat: 'YYYY-MM-DD',
        format: 'YYYY-MM-DD',
      },
    },
    render: (scope) => {
      return scope.row.createTime ? new Date(scope.row.createTime).toLocaleString('zh-CN') : '-';
    },
  },
  { prop: 'operation', label: '操作', width: 80, fixed: 'right' },
];

// 导出列表(携带当前搜索参数,后端遵循数据权限)
const handleExport = () =>
  exportExcel(
    excelFilename('操作日志'),
    PORT1 + '/logs/operation/export',
    proTable.value?.searchParam,
  );
</script>

<style scoped lang="scss">
.table-box {
  height: 100%;
}

.log-params {
  display: inline-block;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}

.duration-warning {
  color: #e6a23c;
  font-weight: 600;
}
.log-params-pre {
  margin: 0;
  max-height: 300px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
}
</style>
