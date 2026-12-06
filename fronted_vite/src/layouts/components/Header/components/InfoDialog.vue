<template>
  <el-dialog v-model="dialogVisible" title="个人信息" width="520px" draggable>
    <el-form
      ref="ruleFormRef"
      label-width="90px"
      label-suffix=" :"
      :model="profileForm"
      :rules="rules"
    >
      <el-form-item label="头像">
        <UploadImg
          :image-url="avatarDisplay"
          width="100px"
          height="100px"
          border-radius="50%"
          @update:image-url="profileForm.avatar = $event"
        />
      </el-form-item>
      <el-form-item label="用户名">
        <el-input :model-value="userStore.userInfo.username" disabled />
      </el-form-item>
      <el-form-item label="姓名" prop="name">
        <el-input v-model="profileForm.name" placeholder="请输入姓名" clearable />
      </el-form-item>
      <el-form-item label="邮箱" prop="email">
        <el-input v-model="profileForm.email" placeholder="请输入邮箱" clearable />
      </el-form-item>
      <el-form-item label="电话" prop="phone">
        <el-input v-model="profileForm.phone" placeholder="请输入电话" clearable />
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="loading" @click="handleConfirm">保存</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import UploadImg from '@/components/Upload/Img.vue';
import { updateProfile } from '@/api/modules/system';
import { getStaticFileUrl } from '@/utils';
import { useUserStore } from '@/stores/modules/user';

const userStore = useUserStore();

const dialogVisible = ref(false);
const loading = ref(false);
const ruleFormRef = ref<FormInstance>();

const profileForm = reactive({
  name: '',
  email: '',
  phone: '',
  avatar: '',
});

// 展示用头像地址（相对路径 resource/upload/... 需拼接 /resource 前缀）
const avatarDisplay = computed(() => getStaticFileUrl(profileForm.avatar));

const rules = reactive<FormRules>({
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  email: [{ type: 'email', message: '邮箱格式不正确', trigger: 'blur' }],
});

const openDialog = () => {
  const { name, email, phone, avatar } = userStore.userInfo;
  profileForm.name = name ?? '';
  profileForm.email = email ?? '';
  profileForm.phone = phone ?? '';
  profileForm.avatar = avatar ?? '';
  dialogVisible.value = true;
};

const handleConfirm = () => {
  ruleFormRef.value?.validate(async (valid) => {
    if (!valid) return;
    loading.value = true;
    try {
      await updateProfile({ ...profileForm });
      // 同步更新 store 中缓存的用户信息
      userStore.setUserInfo({ ...userStore.userInfo, ...profileForm });
      ElMessage.success('资料更新成功');
      dialogVisible.value = false;
    } finally {
      loading.value = false;
    }
  });
};

defineExpose({ openDialog });
</script>
