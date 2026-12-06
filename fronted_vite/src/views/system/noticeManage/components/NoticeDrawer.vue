<template>
  <el-drawer
    v-model="drawerVisible"
    :destroy-on-close="true"
    size="650px"
    :title="`${drawerProps.title}公告`"
  >
    <el-form
      ref="ruleFormRef"
      label-width="90px"
      label-suffix=" :"
      :rules="rules"
      :disabled="drawerProps.isView"
      :model="drawerProps.row"
      :hide-required-asterisk="drawerProps.isView"
    >
      <el-form-item label="标题" prop="title">
        <el-input
          v-model="drawerProps.row!.title"
          placeholder="请填写公告标题"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item label="类型" prop="type">
        <el-select v-model="drawerProps.row!.type" placeholder="请选择类型" style="width: 100%">
          <el-option label="公告" value="notice" />
          <el-option label="通知" value="info" />
        </el-select>
      </el-form-item>
      <el-form-item label="内容" prop="content">
        <WangEditor v-model:value="drawerProps.row!.content!" height="300px" />
      </el-form-item>
      <el-form-item label="置顶" prop="isTop">
        <el-switch v-model="drawerProps.row!.isTop!" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button v-show="!drawerProps.isView" type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="NoticeDrawer">
import { ref, reactive } from 'vue';
import { ElMessage, type FormInstance } from 'element-plus';
import WangEditor from '@/components/WangEditor/index.vue';
import type { Notice } from '@/api/interface';

const rules = reactive({
  title: [{ required: true, message: '请填写公告标题' }],
  type: [{ required: true, message: '请选择类型' }],
  content: [{ required: true, message: '请填写公告内容' }],
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<Notice.CreateNotice>;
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
        ElMessage.success({ message: `${drawerProps.value.title}公告成功！` });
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
