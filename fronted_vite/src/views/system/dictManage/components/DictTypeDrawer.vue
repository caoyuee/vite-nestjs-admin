<template>
  <el-drawer
    v-model="drawerVisible"
    :destroy-on-close="true"
    size="450px"
    :title="`${drawerProps.title}字典类型`"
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
      <el-form-item label="类型名称" prop="name">
        <el-input v-model="drawerProps.row!.name" placeholder="请填写类型名称" clearable></el-input>
      </el-form-item>
      <el-form-item label="类型编码" prop="dictType">
        <el-input
          v-model="drawerProps.row!.dictType"
          placeholder="如 sys_user_sex"
          clearable
          :disabled="drawerProps.title === '编辑'"
        />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-radio-group v-model="drawerProps.row!.status">
          <el-radio :value="1">启用</el-radio>
          <el-radio :value="0">禁用</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="备注" prop="remark">
        <el-input
          v-model="drawerProps.row!.remark"
          type="textarea"
          :rows="3"
          placeholder="请填写备注"
          clearable
        ></el-input>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button v-show="!drawerProps.isView" type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="DictTypeDrawer">
import { ref, reactive } from 'vue';
import { ElMessage, type FormInstance } from 'element-plus';
import type { DictType } from '@/api/interface';

const rules = reactive({
  name: [{ required: true, message: '请填写类型名称' }],
  dictType: [{ required: true, message: '请填写类型编码' }],
  status: [{ required: true, message: '请选择状态' }],
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<DictType.CreateDictType>;
  api?: (params: never) => Promise<unknown>;
  getTableList?: () => void;
}

const drawerVisible = ref(false);
const drawerProps = ref<DrawerProps>({
  isView: false,
  title: '',
  row: {},
});

const acceptParams = (params: DrawerProps) => {
  drawerProps.value = params;
  drawerVisible.value = true;
};

const ruleFormRef = ref<FormInstance>();
const handleSubmit = () => {
  ruleFormRef.value!.validate(async (valid) => {
    if (valid) {
      try {
        await drawerProps.value.api!(drawerProps.value.row as never);
        ElMessage.success({ message: `${drawerProps.value.title}字典类型成功！` });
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
