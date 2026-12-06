<template>
  <div class="table-box">
    <ProTable
      ref="proTable"
      title="参数设置"
      row-key="id"
      :columns="columns"
      :request-api="getConfigList"
      :pagination="true"
    >
      <template #tableHeader>
        <el-button
          v-auth="'system:config:add'"
          type="primary"
          :icon="CirclePlus"
          @click="openDrawer('新增')"
          >新增配置
        </el-button>
      </template>
      <template #configType="scope">
        <el-tag size="small">{{ getTypeText(scope.row.configType) }}</el-tag>
      </template>
      <template #isBuiltin="scope">
        <el-tag :type="scope.row.isBuiltin ? 'warning' : 'info'" size="small">
          {{ scope.row.isBuiltin ? '内置' : '自定义' }}
        </el-tag>
      </template>
      <template #status="scope">
        <el-tag :type="scope.row.status === 1 ? 'success' : 'danger'" size="small">
          {{ scope.row.status === 1 ? '启用' : '禁用' }}
        </el-tag>
      </template>
      <template #operation="scope">
        <el-button type="primary" link :icon="EditPen" @click="openDrawer('编辑', scope.row)">
          编辑
        </el-button>
        <el-button
          v-auth="'system:config:delete'"
          type="primary"
          link
          :icon="Delete"
          :disabled="scope.row.isBuiltin"
          @click="handleDelConfig(scope.row)"
        >
          删除
        </el-button>
      </template>
    </ProTable>
    <ConfigDrawer ref="drawerRef" />
  </div>
</template>

<script setup lang="ts" name="configManage">
import { ref } from 'vue';
import { Delete, EditPen, CirclePlus } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import ProTable from '@/components/ProTable/index.vue';
import { getConfigList, addConfig, editConfig, delConfig } from '@/api/modules/system';
import { useHandleData } from '@/hooks/useHandleData';
import type { Config } from '@/api/interface';
import type { ProTableInstance, ColumnProps } from '@/components/ProTable/interface';
import ConfigDrawer from '@/views/system/configManage/components/ConfigDrawer.vue';

const proTable = ref<ProTableInstance>();

const getTypeText = (type: string): string => {
  const map: Record<string, string> = {
    string: '字符串',
    number: '数字',
    boolean: '布尔',
    json: 'JSON',
  };
  return map[type] ?? type;
};

const columns: ColumnProps<Config.ConfigItem>[] = [
  { prop: 'id', label: 'ID' },
  { prop: 'name', label: '配置名称', minWidth: 140, search: { el: 'input' } },
  { prop: 'configKey', label: '配置键', minWidth: 160, search: { el: 'input' } },
  { prop: 'configValue', label: '配置值', minWidth: 180 },
  {
    prop: 'configType',
    label: '类型',
    width: 100,
    search: { el: 'select', props: { placeholder: '请选择类型' } },
    enum: [
      { label: '字符串', value: 'string' },
      { label: '数字', value: 'number' },
      { label: '布尔', value: 'boolean' },
      { label: 'JSON', value: 'json' },
    ],
  },
  { prop: 'isBuiltin', label: '内置', width: 90 },
  {
    prop: 'status',
    label: '状态',
    width: 90,
    search: { el: 'select', props: { placeholder: '请选择状态' } },
    enum: [
      { label: '启用', value: 1 },
      { label: '禁用', value: 0 },
    ],
  },
  { prop: 'remark', label: '备注', minWidth: 140 },
  { prop: 'createTime', label: '创建时间', width: 170 },
  { prop: 'operation', label: '操作', width: 160, fixed: 'right' },
];

const drawerRef = ref<InstanceType<typeof ConfigDrawer> | null>(null);

const openDrawer = (title: string, row: Partial<Config.ConfigItem> = {}) => {
  const rowData = title === '编辑' ? row : { configType: 'string', isBuiltin: false, status: 1 };
  const params = {
    title,
    isView: title === '查看',
    row: rowData,
    api: title === '新增' ? addConfig : title === '编辑' ? editConfig : undefined,
    getTableList: proTable.value?.getTableList,
  };
  drawerRef.value?.acceptParams(params);
};

const handleDelConfig = async (row: Partial<Config.ConfigItem>) => {
  if (row.isBuiltin) {
    ElMessage.warning('内置参数不可删除');
    return;
  }
  await useHandleData(delConfig, row.id, `删除【${row.name}】配置`);
  proTable.value?.getTableList?.();
};
</script>
