<template>
  <el-drawer
    v-model="drawerVisible"
    :destroy-on-close="true"
    size="450px"
    :title="`${drawerProps.title}角色`"
  >
    <el-form
      ref="ruleFormRef"
      label-width="110px"
      label-suffix=" :"
      :rules="rules"
      :disabled="drawerProps.isView"
      :model="drawerProps.row"
      :hide-required-asterisk="drawerProps.isView"
    >
      <el-form-item label="名称" prop="name">
        <el-input v-model="drawerProps.row!.name" placeholder="请填写名称" clearable></el-input>
      </el-form-item>
      <el-form-item label="角色" prop="role">
        <el-input v-model="drawerProps.row!.role" placeholder="请填写角色" clearable></el-input>
      </el-form-item>
      <el-form-item label="描述" prop="description">
        <el-input v-model="drawerProps.row!.description" placeholder="请描述" clearable></el-input>
      </el-form-item>
      <el-form-item label="角色状态" prop="status">
        <el-radio-group v-model="drawerProps.row!.status">
          <el-radio :value="true">正常</el-radio>
          <el-radio :value="false">禁用</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="数据权限" prop="dataScope">
        <el-select v-model="drawerProps.row!.dataScope" placeholder="请选择数据范围">
          <el-option
            v-for="item in DATA_SCOPE_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item
        v-if="drawerProps.row!.dataScope === DATA_SCOPE_CUSTOM"
        label="自定义部门"
        prop="customDept"
      >
        <el-tree-select
          v-model="drawerProps.row!.customDept"
          :data="departmentTree"
          multiple
          check-strictly
          show-checkbox
          node-key="id"
          :props="{ label: 'name', children: 'children' }"
          style="width: 100%"
          placeholder="请选择部门"
        />
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input v-model="drawerProps.row!.sort" placeholder="请输入排序" clearable></el-input>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button v-show="!drawerProps.isView" type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="RoleDrawer">
import { ref, reactive } from 'vue';
import { ElMessage, type FormInstance } from 'element-plus';
import type { Role, Department } from '@/api/interface';
import { getDepartmentList } from '@/api/modules/system';

// 数据范围选项(与后端 DATA_SCOPE 常量对齐)
const DATA_SCOPE_OPTIONS = [
  { label: '全部数据', value: 1 },
  { label: '自定义部门', value: 2 },
  { label: '本部门', value: 3 },
  { label: '本部门及以下', value: 4 },
  { label: '仅本人', value: 5 },
];
const DATA_SCOPE_CUSTOM = 2;

const rules = reactive({
  name: [{ required: true, message: '请填写名称' }],
  role: [{ required: true, message: '请填写角色' }],
  description: [{ required: false, message: '请描述' }],
  sort: [{ required: false, message: '请填写排序' }],
  status: [{ required: true, message: '请选择状态' }],
  dataScope: [{ required: true, message: '请选择数据范围' }],
  customDept: [
    {
      validator: (
        _rule: unknown,
        value: number[] | undefined,
        callback: (error?: Error) => void,
      ) => {
        if (
          drawerProps.value.row.dataScope === DATA_SCOPE_CUSTOM &&
          (!value || value.length === 0)
        ) {
          callback(new Error('自定义数据范围时必须选择部门'));
        } else {
          callback();
        }
      },
      trigger: 'change',
    },
  ],
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<Role.CreateRole>;
  api?: (params: never) => Promise<unknown>;
  getTableList?: () => void;
}

const drawerVisible = ref(false);
const drawerProps = ref<DrawerProps>({
  isView: false,
  title: '',
  row: {},
});

// 部门树数据(后端部门列表接口直接返回树形结构)
const departmentTree = ref<Department.DepartmentItem[]>([]);

const loadDepartmentTree = async () => {
  if (departmentTree.value.length > 0) return;
  const result = await getDepartmentList({ pageNum: 1, pageSize: 999 });
  departmentTree.value = result.data.list ?? [];
};

// 接收父组件传过来的参数
const acceptParams = async (params: DrawerProps) => {
  drawerProps.value = params;
  // 默认值:全部数据;customDept 保证为数组(el-tree-select 多选需要)
  drawerProps.value.row.dataScope = drawerProps.value.row.dataScope ?? 1;
  drawerProps.value.row.customDept = drawerProps.value.row.customDept ?? [];
  drawerVisible.value = true;
  if (!params.isView) {
    // 编辑自定义范围角色时需要部门树;提前加载避免切换下拉时闪烁
    loadDepartmentTree().catch(() => ElMessage.error('部门数据加载失败'));
  }
};

// 提交数据(新增/编辑)
const ruleFormRef = ref<FormInstance>();
const handleSubmit = () => {
  // 校验表单
  ruleFormRef.value!.validate(async (valid) => {
    if (valid) {
      try {
        await drawerProps.value.api!(drawerProps.value.row as never);
        ElMessage.success({ message: `${drawerProps.value.title}角色成功！` });
        drawerProps.value.getTableList!();
        drawerVisible.value = false;
      } catch (error) {
        console.log(error);
      }
    }
  });
};

defineExpose({
  acceptParams,
});
</script>
