<template>
  <div class="table-box">
    <ProTable
      ref="proTable"
      title="用户列表"
      row-key="id"
      :indent="20"
      :columns="columns"
      :request-api="getSystemUserList"
      :pagination="true"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-button
          v-auth="'system:user:add'"
          type="primary"
          :icon="CirclePlus"
          @click="openDrawer('新增')"
          >新增用户
        </el-button>
        <el-button
          v-auth="'system:user:export'"
          type="warning"
          :icon="Download"
          @click="handleExport"
          >导出</el-button
        >
        <el-button
          v-auth="'system:user:import'"
          type="primary"
          plain
          :icon="Upload"
          @click="openImport"
          >导入</el-button
        >
      </template>
      <template #operation="scope">
        <el-button
          v-auth="'system:user:edit'"
          type="primary"
          link
          :icon="Link"
          @click="openBind(scope.row)"
        >
          绑定
        </el-button>
        <el-button
          v-auth="'system:user:edit'"
          type="primary"
          link
          :icon="EditPen"
          @click="openDrawer('编辑', scope.row)"
        >
          编辑
        </el-button>
        <el-button
          v-auth="'system:user:delete'"
          type="primary"
          link
          :icon="Delete"
          @click="handleDeleteUser(scope.row)"
        >
          删除
        </el-button>
      </template>
    </ProTable>
    <BindDialog ref="bindDialogRef" />
    <UserDrawer ref="drawerRef" />
    <ImportDialog ref="importRef" @done="proTable?.getTableList" />
  </div>
</template>

<script setup lang="ts" name="UserManage">
import { ref } from 'vue';
import { Delete, EditPen, CirclePlus, Link, Download, Upload } from '@element-plus/icons-vue';
import ProTable from '@/components/ProTable/index.vue';
import {
  getSystemUserList,
  createSystemUser,
  updateSystemUser,
  deleteSystemUser,
  getDepartmentList,
  getPostList,
} from '@/api/modules/system';
import { exportExcel, excelFilename } from '@/utils/export-excel';
import { useHandleData } from '@/hooks/useHandleData';
import type { SystemUser, Department, Post } from '@/api/interface';
import type { ProTableInstance, ColumnProps } from '@/components/ProTable/interface';
import UserDrawer from '@/views/system/userManage/components/UserDrawer.vue';
import ImportDialog from '@/views/system/userManage/components/ImportDialog.vue';
import BindDialog from './components/BindDialog.vue';
// ProTable 实例
const proTable = ref<ProTableInstance>();
const departmentOptions = ref<Department.DepartmentItem[]>([]);
type UserForm = Partial<SystemUser.CreateUser> & Partial<SystemUser.UpdateUser>;

const postOptions = ref<Post.PostItem[]>([]);

const getPostOptions = async () => {
  const result = await getPostList({ pageNum: 1, pageSize: 999 });
  postOptions.value = result.data.list ?? [];
  return postOptions.value;
};

const ensurePostOptions = async () => {
  if (postOptions.value.length > 0) return;
  await getPostOptions();
};

const getDepartmentOptions = async () => {
  const result = await getDepartmentList({ pageNum: 1, pageSize: 999 });
  departmentOptions.value = result.data.list ?? [];
  return departmentOptions.value;
};

const ensureDepartmentOptions = async () => {
  if (departmentOptions.value.length > 0) return;
  await getDepartmentOptions();
};

// 表格配置项
const columns: ColumnProps<SystemUser.UserItem>[] = [
  { prop: 'id', label: 'ID' },
  { prop: 'name', label: '昵称', search: { el: 'input' } },
  { prop: 'username', label: '登录账号', search: { el: 'input' } },
  {
    prop: 'departmentId',
    label: '所属部门',
    enum: getDepartmentOptions,
    fieldNames: { label: 'name', value: 'id', children: 'children' },
    isFilterEnum: false,
    search: { el: 'tree-select', props: { filterable: true, checkStrictly: true } },
    render: (scope) => scope.row.departmentName || '未分配',
  },
  {
    prop: 'postId',
    label: '岗位',
    enum: getPostOptions,
    fieldNames: { label: 'name', value: 'id' },
    isFilterEnum: false,
    search: {
      el: 'select',
      props: { filterable: true, clearable: true, placeholder: '请选择岗位' },
    },
    render: (scope) => scope.row.postName || '未分配',
  },
  { prop: 'roles', label: '角色', search: { el: 'input' } },
  {
    prop: 'status',
    label: '状态',
    enum: [
      { label: '正常', value: true },
      { label: '禁用', value: false },
    ],
    search: { el: 'input' },
  },
  { prop: 'email', label: '邮箱' },
  { prop: 'phone', label: '手机号' },
  { prop: 'createTime', label: '创建时间' },
  { prop: 'updateTime', label: '更新时间' },
  { prop: 'operation', label: '操作', width: 250, fixed: 'right' },
];

// 打开 drawer(新增、查看、编辑)
const drawerRef = ref<InstanceType<typeof UserDrawer> | null>(null);
/**
 *
 * @param title
 * @param row
 */
const openDrawer = async (title: string, row: Partial<SystemUser.UserItem> = {}) => {
  await ensureDepartmentOptions();
  await ensurePostOptions();
  const rowData = title === '编辑' ? row : { password: '', status: true };
  const submitApi =
    title === '新增'
      ? (params: UserForm) => createSystemUser(params as SystemUser.CreateUser)
      : title === '编辑'
        ? (params: UserForm) => updateSystemUser(params)
        : undefined;
  const params = {
    title,
    isView: title === '查看',
    row: rowData,
    api: submitApi,
    getTableList: proTable.value?.getTableList,
    departmentOptions: departmentOptions.value,
    postOptions: postOptions.value,
  };
  drawerRef.value?.acceptParams(params);
};
/**
 *
 * @param row
 */
const handleDeleteUser = async (row: Partial<SystemUser.UserItem>) => {
  await useHandleData(deleteSystemUser, row.id, `删除【${row.name}】用户`);
  proTable.value?.getTableList?.();
};

const bindDialogRef = ref<InstanceType<typeof BindDialog> | null>(null);
/**
 *
 * @param row
 */
const openBind = (row: Partial<SystemUser.UserItem>) => {
  const params = {
    row,
    getTableList: proTable.value?.getTableList,
  };
  bindDialogRef.value?.openDialog(params);
};

// 导出列表(携带当前搜索参数,后端遵循数据权限)
const handleExport = () =>
  exportExcel(excelFilename('用户列表'), '/users/export', proTable.value?.searchParam);

// 打开批量导入对话框
const importRef = ref<InstanceType<typeof ImportDialog> | null>(null);
const openImport = () => importRef.value?.acceptParams();
</script>
