<template>
  <el-drawer
    v-model="drawerVisible"
    :destroy-on-close="true"
    size="450px"
    :title="`${drawerProps.title}字典数据`"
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
      <el-form-item label="字典类型" prop="dictType">
        <el-input v-model="drawerProps.row!.dictType" disabled></el-input>
      </el-form-item>
      <el-form-item label="显示文本" prop="label">
        <el-input
          v-model="drawerProps.row!.label"
          placeholder="请填写显示文本"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item label="实际值" prop="value">
        <el-input v-model="drawerProps.row!.value" placeholder="请填写实际值" clearable></el-input>
      </el-form-item>
      <el-form-item label="标签类型" prop="tag">
        <el-select
          v-model="drawerProps.row!.tag"
          placeholder="请选择标签类型"
          clearable
          style="width: 100%"
        >
          <el-option label="success" value="success">
            <el-tag type="success">success</el-tag>
          </el-option>
          <el-option label="info" value="info">
            <el-tag type="info">info</el-tag>
          </el-option>
          <el-option label="warning" value="warning">
            <el-tag type="warning">warning</el-tag>
          </el-option>
          <el-option label="danger" value="danger">
            <el-tag type="danger">danger</el-tag>
          </el-option>
        </el-select>
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input-number
          v-model="drawerProps.row!.sort"
          :min="0"
          placeholder="请输入排序"
          style="width: 100%"
        ></el-input-number>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-radio-group v-model="drawerProps.row!.status">
          <el-radio :value="1">启用</el-radio>
          <el-radio :value="0">禁用</el-radio>
        </el-radio-group>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button v-show="!drawerProps.isView" type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="DictDataDrawer">
import { ref, reactive } from 'vue';
import { ElMessage, type FormInstance } from 'element-plus';
import type { DictData } from '@/api/interface';

const rules = reactive({
  label: [{ required: true, message: '请填写显示文本' }],
  value: [{ required: true, message: '请填写实际值' }],
  tag: [{ required: true, message: '请选择标签类型' }],
  status: [{ required: true, message: '请选择状态' }],
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<DictData.CreateDictData>;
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
        ElMessage.success({ message: `${drawerProps.value.title}字典数据成功！` });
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
