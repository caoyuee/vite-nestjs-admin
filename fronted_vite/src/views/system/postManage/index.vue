<template>
  <div class="table-box">
    <ProTable
      ref="proTable"
      title="岗位列表"
      row-key="id"
      :columns="columns"
      :request-api="getPostList"
      :pagination="true"
    >
      <template #tableHeader>
        <el-button
          v-auth="'system:post:add'"
          type="primary"
          :icon="CirclePlus"
          @click="openDrawer('新增')"
          >新增岗位
        </el-button>
      </template>
      <template #status="scope">
        <el-tag :type="scope.row.status ? 'success' : 'danger'">{{
          scope.row.status ? '正常' : '禁用'
        }}</el-tag>
      </template>
      <template #operation="scope">
        <el-button
          v-auth="'system:post:edit'"
          type="primary"
          link
          :icon="EditPen"
          @click="openDrawer('编辑', scope.row)"
        >
          编辑
        </el-button>
        <el-button
          v-auth="'system:post:delete'"
          type="primary"
          link
          :icon="Delete"
          @click="handleDelPost(scope.row)"
        >
          删除
        </el-button>
      </template>
    </ProTable>
    <PostDrawer ref="drawerRef" />
  </div>
</template>

<script setup lang="ts" name="postManage">
import { ref } from 'vue';
import { Delete, EditPen, CirclePlus } from '@element-plus/icons-vue';
import ProTable from '@/components/ProTable/index.vue';
import { getPostList, addPost, editPost, delPost } from '@/api/modules/system';
import { useHandleData } from '@/hooks/useHandleData';
import type { Post } from '@/api/interface';
import type { ProTableInstance, ColumnProps } from '@/components/ProTable/interface';
import PostDrawer from '@/views/system/postManage/components/PostDrawer.vue';

const proTable = ref<ProTableInstance>();

const columns: ColumnProps<Post.PostItem>[] = [
  { prop: 'id', label: 'ID' },
  { prop: 'name', label: '岗位名称', search: { el: 'input' } },
  { prop: 'code', label: '岗位编码', search: { el: 'input' } },
  { prop: 'sort', label: '排序' },
  {
    prop: 'status',
    label: '状态',
    search: {
      el: 'select',
      props: { placeholder: '请选择状态' },
    },
    enum: [
      { label: '正常', value: true },
      { label: '禁用', value: false },
    ],
  },
  { prop: 'remark', label: '备注' },
  { prop: 'createTime', label: '创建时间' },
  { prop: 'operation', label: '操作', width: 180, fixed: 'right' },
];

const drawerRef = ref<InstanceType<typeof PostDrawer> | null>(null);

const openDrawer = (title: string, row: Partial<Post.PostItem> = {}) => {
  const rowData = title === '编辑' ? row : {};
  const params = {
    title,
    isView: title === '查看',
    row: rowData,
    api: title === '新增' ? addPost : title === '编辑' ? editPost : undefined,
    getTableList: proTable.value?.getTableList,
  };
  drawerRef.value?.acceptParams(params);
};

const handleDelPost = async (row: Partial<Post.PostItem>) => {
  await useHandleData(delPost, row.id, `删除【${row.name}】岗位`);
  proTable.value?.getTableList?.();
};
</script>
