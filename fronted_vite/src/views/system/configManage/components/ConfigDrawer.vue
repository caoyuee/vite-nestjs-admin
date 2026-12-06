<template>
  <el-drawer
    v-model="drawerVisible"
    :destroy-on-close="true"
    size="550px"
    :title="`${drawerProps.title}配置`"
  >
    <el-form
      ref="ruleFormRef"
      label-width="100px"
      label-suffix=" :"
      :rules="rules"
      :disabled="drawerProps.isView"
      :model="drawerProps.row"
      :hide-required-asterisk="drawerProps.isView"
    >
      <el-form-item label="配置名称" prop="name">
        <el-input v-model="drawerProps.row!.name" placeholder="请填写配置名称" clearable></el-input>
      </el-form-item>
      <el-form-item label="配置键" prop="configKey">
        <el-input
          v-model="drawerProps.row!.configKey"
          placeholder="请填写配置键"
          clearable
          :disabled="drawerProps.title === '编辑' && drawerProps.row!.isBuiltin"
        />
      </el-form-item>
      <el-form-item label="配置值" prop="configValue">
        <el-input
          v-model="drawerProps.row!.configValue"
          placeholder="请填写配置值"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item label="类型" prop="configType">
        <el-select
          v-model="drawerProps.row!.configType"
          placeholder="请选择类型"
          style="width: 100%"
        >
          <el-option label="字符串" value="string" />
          <el-option label="数字" value="number" />
          <el-option label="布尔" value="boolean" />
          <el-option label="JSON" value="json" />
        </el-select>
      </el-form-item>
      <el-form-item label="内置" prop="isBuiltin">
        <el-switch v-model="drawerProps.row!.isBuiltin!" :disabled="drawerProps.title === '编辑'" />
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

<script setup lang="ts" name="ConfigDrawer">
import { ref, reactive } from 'vue';
import { ElMessage, type FormInstance } from 'element-plus';
import type { Config } from '@/api/interface';

const rules = reactive({
  name: [{ required: true, message: '请填写配置名称' }],
  configKey: [{ required: true, message: '请填写配置键' }],
  configValue: [{ required: true, message: '请填写配置值' }],
  configType: [{ required: true, message: '请选择类型' }],
  status: [{ required: true, message: '请选择状态' }],
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<Config.CreateConfig>;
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
        ElMessage.success({ message: `${drawerProps.value.title}配置成功！` });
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
