<template>
  <div class="table-box">
    <ProTable
      ref="proTable"
      title="角色列表"
      row-key="path"
      :indent="20"
      :columns="columns"
      :request-api="getRoleList"
      :pagination="true"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-button
          v-auth="'system:role:add'"
          type="primary"
          :icon="CirclePlus"
          @click="openDrawer('新增')"
          >新增角色
        </el-button>
        <el-button
          v-auth="'system:role:export'"
          type="warning"
          :icon="Download"
          @click="handleExport"
          >导出</el-button
        >
      </template>
      <template #operation="scope">
        <el-button
          v-auth="'system:role:auth'"
          type="primary"
          link
          :icon="Magnet"
          @click="openAuth(scope.row)"
        >
          授权
        </el-button>
        <el-button
          v-auth="'system:role:edit'"
          type="primary"
          link
          :icon="EditPen"
          @click="openDrawer('编辑', scope.row)"
        >
          编辑
        </el-button>
        <el-button
          v-auth="'system:role:delete'"
          type="primary"
          link
          :icon="Delete"
          @click="handleDelRole(scope.row)"
        >
          删除
        </el-button>
      </template>
    </ProTable>
    <RoleDrawer ref="drawerRef" />
    <AuthDrawer ref="drawerAuth" />
  </div>
</template>

<script setup lang="ts" name="roleManage">
import { ref } from 'vue';
import { Delete, EditPen, CirclePlus, Magnet, Download } from '@element-plus/icons-vue';
// import authMenuList from "@/assets/json/authMenuList.json";
import ProTable from '@/components/ProTable/index.vue';
import { getRoleList, addRole, editRole, delRole, authRole } from '@/api/modules/system';
import { exportExcel, excelFilename } from '@/utils/export-excel';
import { useHandleData } from '@/hooks/useHandleData';
import type { Role } from '@/api/interface';
import type { ProTableInstance, ColumnProps } from '@/components/ProTable/interface';
import RoleDrawer from '@/views/system/roleManage/components/RoleDrawer.vue';
import AuthDrawer from '@/views/system/roleManage/components/AuthDrawer.vue';
// ProTable 实例
const proTable = ref<ProTableInstance>();

// 表格配置项
const columns: ColumnProps[] = [
  { prop: 'id', label: 'ID' },
  { prop: 'sort', label: '排序' },
  { prop: 'name', label: '名称', search: { el: 'input' } },
  { prop: 'role', label: '角色', search: { el: 'input' } },
  { prop: 'description', label: '角色描述' },
  {
    prop: 'status',
    label: '状态',
    enum: [
      { label: '正常', value: true },
      { label: '禁用', value: false },
    ],
    search: { el: 'input' },
  },
  {
    prop: 'dataScope',
    label: '数据权限',
    enum: [
      { label: '全部数据', value: 1 },
      { label: '自定义部门', value: 2 },
      { label: '本部门', value: 3 },
      { label: '本部门及以下', value: 4 },
      { label: '仅本人', value: 5 },
    ],
  },
  { prop: 'createTime', label: '创建时间' },
  { prop: 'updateTime', label: '更新时间' },
  { prop: 'operation', label: '操作', width: 250, fixed: 'right' },
];

// 打开 drawer(新增、查看、编辑)
const drawerRef = ref<InstanceType<typeof RoleDrawer> | null>(null);
/**
 *
 * @param title
 * @param row
 */
const openDrawer = (title: string, row: Partial<Role.RoleItem> = {}) => {
  // 数据权限默认值:全部数据 + 空自定义部门(编辑时被已有值覆盖)
  const baseRow: Partial<Role.RoleItem> = { dataScope: 1, customDept: [], ...row };
  const rowData = title === '编辑' ? baseRow : { dataScope: 1, customDept: [] as number[] };
  const params = {
    title,
    isView: title === '查看',
    row: rowData,
    api: title === '新增' ? addRole : title === '编辑' ? editRole : undefined,
    getTableList: proTable.value?.getTableList,
  };
  drawerRef.value?.acceptParams(params);
};

const handleDelRole = async (row: Partial<Role.RoleItem>) => {
  await useHandleData(delRole, row.id, `删除【${row.name}】角色`);
  proTable.value?.getTableList?.();
};
//打开授权
const drawerAuth = ref<InstanceType<typeof AuthDrawer> | null>(null);
/**
 *
 * @param title
 * @param row
 */
const openAuth = (row: Partial<Role.RoleItem> = {}) => {
  const params = {
    row,
    api: authRole,
    getTableList: proTable.value?.getTableList,
  };
  drawerAuth.value?.acceptParams(params);
};

// 导出列表(携带当前搜索参数,后端遵循数据权限)
const handleExport = () =>
  exportExcel(excelFilename('角色列表'), '/roles/export', proTable.value?.searchParam);
</script>
