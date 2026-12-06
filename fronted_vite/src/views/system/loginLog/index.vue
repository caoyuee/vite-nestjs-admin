<template>
  <div class="table-box">
    <ProTable
      ref="proTable"
      title="登录日志"
      :columns="columns"
      :request-api="getTableList"
      :pagination="true"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-button
          v-auth="'system:loginlog:clear'"
          type="danger"
          :icon="Delete"
          plain
          @click="handleClearLogs"
        >
          清空登录日志
        </el-button>
        <el-button type="primary" :icon="Refresh" plain @click="handleRefresh"> 刷新 </el-button>
        <el-button
          v-auth="'system:loginlog:export'"
          type="warning"
          :icon="Download"
          @click="handleExport"
          >导出</el-button
        >
      </template>

      <!-- 登录状态 -->
      <template #status="scope">
        <el-tag :type="scope.row.status ? 'success' : 'danger'" size="small">
          {{ scope.row.status ? '成功' : '失败' }}
        </el-tag>
      </template>

      <!-- 结果描述 -->
      <template #message="scope">
        <el-tooltip :content="scope.row.message || '-'" placement="top" :show-after="500">
          <span class="log-message">{{ scope.row.message || '-' }}</span>
        </el-tooltip>
      </template>
    </ProTable>
  </div>
</template>

<script setup lang="ts" name="loginLog">
import { ref } from 'vue';
import { Delete, Refresh, Download } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import ProTable from '@/components/ProTable/index.vue';
import type { ProTableInstance, ColumnProps, SearchParam } from '@/components/ProTable/interface';
import { getLoginLogs, clearLoginLogs } from '@/api/modules/system';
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
  return getLoginLogs(newParams as System.LoginLogParams);
};

/**
 * 刷新列表
 */
const handleRefresh = () => {
  proTable.value?.getTableList();
  ElMessage.success('刷新成功');
};

/**
 * 清空登录日志
 */
const handleClearLogs = async () => {
  try {
    await ElMessageBox.confirm('确定要清空所有登录日志吗？此操作不可恢复！', '温馨提醒', {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    });
    await clearLoginLogs();
    ElMessage.success('清空成功');
    proTable.value?.getTableList();
  } catch (error: unknown) {
    if (error !== 'cancel') {
      ElMessage.error(error instanceof Error ? error.message : '清空登录日志失败');
    }
  }
};

// 表格配置项
const columns: ColumnProps[] = [
  { type: 'index', label: '序号', width: 70 },
  {
    prop: 'username',
    label: '用户名',
    minWidth: 120,
    search: { el: 'input', props: { placeholder: '请输入用户名' } },
  },
  {
    prop: 'ip',
    label: '登录IP',
    minWidth: 130,
  },
  {
    prop: 'browser',
    label: '浏览器',
    width: 110,
  },
  {
    prop: 'os',
    label: '操作系统',
    width: 120,
  },
  {
    prop: 'status',
    label: '登录状态',
    width: 110,
    search: {
      el: 'select',
      props: { placeholder: '请选择状态' },
      defaultValue: undefined,
    },
    enum: [
      { label: '成功', value: true },
      { label: '失败', value: false },
    ],
  },
  {
    prop: 'message',
    label: '结果描述',
    minWidth: 160,
  },
  {
    prop: 'createTime',
    label: '登录时间',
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
];

// 导出列表(携带当前搜索参数,后端遵循数据权限)
const handleExport = () =>
  exportExcel(excelFilename('登录日志'), PORT1 + '/logs/login/export', proTable.value?.searchParam);
</script>

<style scoped lang="scss">
.table-box {
  height: 100%;
}

.log-message {
  display: inline-block;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}
</style>
