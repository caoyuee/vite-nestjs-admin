<template>
  <div class="task-page">
    <!-- 任务列表区 -->
    <div class="task-section card">
      <ProTable
        ref="taskTableRef"
        title="定时任务"
        row-key="id"
        :columns="taskColumns"
        :request-api="getTaskList"
        :pagination="true"
      >
        <template #status="scope">
          <el-switch
            v-auth="'system:task:edit'"
            :model-value="scope.row.status === 1"
            @change="(val: string | number | boolean) => handleToggle(scope.row, val)"
          />
        </template>
        <template #operation="scope">
          <el-button type="primary" link :icon="View" @click="handleViewLogs(scope.row)"
            >查看日志</el-button
          >
          <el-button
            v-auth="'system:task:edit'"
            type="primary"
            link
            :icon="EditPen"
            @click="openTaskDrawer('编辑', scope.row)"
            >编辑</el-button
          >
          <el-button
            v-auth="'system:task:delete'"
            type="danger"
            link
            :icon="Delete"
            @click="handleDeleteTask(scope.row)"
            >删除</el-button
          >
        </template>
      </ProTable>
    </div>

    <!-- 执行日志区 -->
    <div class="task-section card">
      <ProTable
        ref="logTableRef"
        :title="selectedTask ? `${selectedTask.taskName} - 执行日志` : '执行日志'"
        row-key="id"
        :columns="logColumns"
        :request-api="getLogList"
        :pagination="true"
        :request-auto="false"
      >
        <template #tableHeader>
          <el-button
            v-auth="'system:task:add'"
            type="primary"
            :icon="CirclePlus"
            @click="openTaskDrawer('新增')"
            >新增任务</el-button
          >
          <el-button type="danger" :icon="Delete" plain @click="handleClearLogs"
            >清空日志</el-button
          >
        </template>
        <template #status="scope">
          <el-tag :type="scope.row.status === 1 ? 'success' : 'danger'" size="small">
            {{ scope.row.status === 1 ? '成功' : '失败' }}
          </el-tag>
        </template>
        <template #duration="scope">
          <span>{{ scope.row.duration }}ms</span>
        </template>
      </ProTable>
    </div>
    <TaskDrawer ref="taskDrawerRef" />
  </div>
</template>

<script setup lang="ts" name="timingTask">
import { ref } from 'vue';
import { CirclePlus, Delete, EditPen, View } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import ProTable from '@/components/ProTable/index.vue';
import {
    getTaskList,
    toggleTask,
    getTaskLogs,
    clearTaskLogs,
    deleteTask,
  } from '@/api/modules/system';
import { useHandleData } from '@/hooks/useHandleData';
import type { Task } from '@/api/interface';
import type { ProTableInstance, ColumnProps, SearchParam } from '@/components/ProTable/interface';
import TaskDrawer from '@/views/system/timingTask/components/TaskDrawer.vue';

const taskTableRef = ref<ProTableInstance>();
const logTableRef = ref<ProTableInstance>();
const selectedTask = ref<Task.CronTask | null>(null);

const taskColumns: ColumnProps<Task.CronTask>[] = [
  { prop: 'taskName', label: '任务名称', minWidth: 140 },
  { prop: 'taskKey', label: '任务键', minWidth: 160, search: { el: 'input' } },
  { prop: 'cron', label: 'Cron 表达式', width: 140 },
  { prop: 'status', label: '状态', width: 90 },
  { prop: 'description', label: '描述', minWidth: 200 },
  { prop: 'operation', label: '操作', width: 110, fixed: 'right' },
];

const logColumns: ColumnProps<Task.TaskLog>[] = [
  { prop: 'taskName', label: '任务名称', minWidth: 140 },
  { prop: 'startTime', label: '开始时间', width: 170 },
  { prop: 'endTime', label: '结束时间', width: 170 },
  { prop: 'duration', label: '耗时', width: 90 },
  { prop: 'status', label: '结果', width: 90 },
  { prop: 'message', label: '信息', minWidth: 220 },
];

const handleToggle = async (row: Task.CronTask, val: string | number | boolean) => {
  const status = val ? 1 : 0;
  try {
    await toggleTask(row.id, status);
    ElMessage.success(status === 1 ? '已启用' : '已停用');
    taskTableRef.value?.getTableList?.();
  } catch {
    ElMessage.error('切换状态失败');
  }
};

// 新增/编辑任务抽屉
  const taskDrawerRef = ref<InstanceType<typeof TaskDrawer> | null>(null);
  const openTaskDrawer = (title: '新增' | '编辑', row?: Task.CronTask) => {
    taskDrawerRef.value?.acceptParams({
      title,
      row: row ?? {},
      getTableList: () => taskTableRef.value?.getTableList?.(),
    });
  };

  // 删除任务(含执行日志)
  const handleDeleteTask = async (row: Task.CronTask) => {
    await useHandleData(deleteTask, row.taskKey, `删除【${row.taskName}】任务`);
    taskTableRef.value?.getTableList?.();
  };

  const handleViewLogs = (row: Task.CronTask) => {
  selectedTask.value = row;
  logTableRef.value?.reset?.();
};

const getLogList = (params: SearchParam) => {
  if (!selectedTask.value) {
    return Promise.resolve({
      data: { list: [], total: 0, pageNum: params.pageNum || 1, pageSize: params.pageSize || 10 },
    });
  }
  return getTaskLogs(selectedTask.value.taskKey, params as Task.QueryTaskLog);
};

const handleClearLogs = async () => {
  if (!selectedTask.value) {
    ElMessage.warning('请先在任务列表选择任务查看日志');
    return;
  }
  await useHandleData(
    clearTaskLogs,
    selectedTask.value.taskKey,
    `清空【${selectedTask.value.taskName}】执行日志`,
  );
  logTableRef.value?.getTableList?.();
};
</script>

<style scoped lang="scss">
.task-page {
  display: flex;
  flex-direction: column;
  gap: 16px;

  .task-section {
    padding: 16px;
  }
}
</style>
