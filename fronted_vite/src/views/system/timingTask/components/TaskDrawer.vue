<template>
  <el-drawer
    v-model="drawerVisible"
    :destroy-on-close="true"
    size="480px"
    :title="`${drawerProps.title}定时任务`"
  >
    <el-form
      ref="ruleFormRef"
      label-width="100px"
      label-suffix=" :"
      :rules="rules"
      :model="drawerProps.row"
      hide-required-asterisk
    >
      <el-form-item label="任务标识" prop="taskKey">
        <el-input
          v-model="drawerProps.row!.taskKey"
          placeholder="唯一标识,如 clean_notice_log"
          :disabled="drawerProps.title === '编辑'"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item label="任务名称" prop="taskName">
        <el-input
          v-model="drawerProps.row!.taskName"
          placeholder="请填写任务名称"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item label="Cron 表达式" prop="cron">
        <el-input
          v-model="drawerProps.row!.cron"
          placeholder="如 0 02 * * *(每天 2 点)"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item label="动作类型" prop="actionType">
        <el-select
          v-model="drawerProps.row!.actionType"
          placeholder="请选择动作类型"
          style="width: 100%"
        >
          <el-option label="清理过期操作日志" value="clean_operation_log" />
          <el-option label="清理过期登录日志" value="clean_login_log" />
          <el-option label="扫描过期上传文件" value="clean_temp_file" />
          <el-option label="清理任务执行日志" value="clean_task_log" />
        </el-select>
      </el-form-item>
      <el-form-item
        v-if="drawerProps.row!.actionType !== 'clean_task_log'"
        :label="paramLabel"
        prop="retainDays"
      >
        <el-input-number v-model="retainDays" :min="1" :max="365" style="width: 100%" />
        <span class="param-unit">天</span>
      </el-form-item>
      <el-form-item v-else label="保留条数" prop="keepCount">
        <el-input-number
          v-model="keepCount"
          :min="100"
          :max="100000"
          :step="100"
          style="width: 100%"
        />
        <span class="param-unit">条</span>
      </el-form-item>
      <el-form-item label="描述" prop="description">
        <el-input
          v-model="drawerProps.row!.description"
          type="textarea"
          :rows="2"
          placeholder="请填写任务描述"
          clearable
        ></el-input>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="TaskDrawer">
import { ref, reactive, computed } from 'vue';
import { ElMessage, type FormInstance } from 'element-plus';
import { createTask, updateTask } from '@/api/modules/system';
import type { Task } from '@/api/interface';

interface DrawerProps {
  title: string;
  row: Partial<Task.CronTask>;
  getTableList?: () => void;
}

const ruleFormRef = ref<FormInstance>();
const drawerVisible = ref(false);
const drawerProps = ref<DrawerProps>({ title: '', row: {} });
const retainDays = ref(30);
const keepCount = ref(1000);

const paramLabel = computed(() =>
  drawerProps.value.row.actionType === 'clean_temp_file' ? '扫描保留' : '日志保留',
);

const rules = reactive({
  taskKey: [{ required: true, message: '请填写任务标识' }],
  taskName: [{ required: true, message: '请填写任务名称' }],
  cron: [{ required: true, message: '请填写 cron 表达式' }],
  actionType: [{ required: true, message: '请选择动作类型' }],
});

const acceptParams = (params: DrawerProps) => {
  drawerProps.value = params;
  const row = params.row;
  drawerProps.value.row = {
    ...row,
    actionType: row.actionType ?? 'clean_operation_log',
  };
  // 回填动作参数
  const config = row.config ?? null;
  retainDays.value = config?.retainDays ?? 30;
  keepCount.value = config?.keepCount ?? 1000;
  drawerVisible.value = true;
};

const handleSubmit = async () => {
  ruleFormRef.value?.validate(async (valid) => {
    if (!valid) return;
    await doSubmit();
  });
};

const doSubmit = async () => {
  const row = drawerProps.value.row;
  const config =
    row.actionType === 'clean_task_log'
      ? { keepCount: keepCount.value }
      : { retainDays: retainDays.value };

  if (drawerProps.value.title === '新增') {
    await createTask({
      taskKey: row.taskKey ?? '',
      taskName: row.taskName ?? '',
      cron: row.cron ?? '',
      actionType: row.actionType ?? 'clean_operation_log',
      config,
      description: row.description ?? '',
    });
    ElMessage.success('任务创建成功');
  } else {
    await updateTask(row.id ?? '', {
      taskName: row.taskName,
      cron: row.cron,
      actionType: row.actionType,
      config,
      description: row.description,
    });
    ElMessage.success('任务更新成功');
  }
  drawerVisible.value = false;
  drawerProps.value.getTableList?.();
};

defineExpose({ acceptParams });
</script>

<style scoped>
.param-unit {
  margin-left: 8px;
  color: var(--el-text-color-secondary);
}
</style>
