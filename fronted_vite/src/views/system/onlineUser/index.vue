<template>
  <div class="table-box">
    <ProTable
      ref="proTable"
      title="在线用户"
      :columns="columns"
      :request-api="getOnlineUserList"
      :pagination="true"
    >
      <template #operation="scope">
        <el-button
          v-auth="'system:online:forceLogout'"
          type="danger"
          link
          :icon="Delete"
          @click="handleForceLogout(scope.row)"
          >强退</el-button
        >
      </template>
    </ProTable>
  </div>
</template>

<script setup lang="ts" name="onlineUser">
import { ref } from 'vue';
import { Delete } from '@element-plus/icons-vue';
import ProTable from '@/components/ProTable/index.vue';
import { getOnlineUserList, forceLogoutOnlineUser } from '@/api/modules/system';
import { useHandleData } from '@/hooks/useHandleData';
import type { Online } from '@/api/interface';
import type { ProTableInstance, ColumnProps } from '@/components/ProTable/interface';

const proTable = ref<ProTableInstance>();

const columns: ColumnProps<Online.OnlineUserItem>[] = [
  { prop: 'username', label: '用户名', search: { el: 'input' } },
  { prop: 'name', label: '姓名' },
  { prop: 'ip', label: '登录 IP' },
  { prop: 'browser', label: '浏览器' },
  { prop: 'os', label: '操作系统' },
  { prop: 'loginTime', label: '登录时间' },
  { prop: 'operation', label: '操作', width: 120, fixed: 'right' },
];

// 强制下线(强退自己等同登出,后端删除会话后旧 token 立即失效)
const handleForceLogout = async (row: Online.OnlineUserItem) => {
  await useHandleData(forceLogoutOnlineUser, row.userId, `强制下线【${row.name || row.username}】`);
  proTable.value?.getTableList?.();
};
</script>
