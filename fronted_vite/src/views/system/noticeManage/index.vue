<template>
  <div class="table-box">
    <ProTable
      ref="proTable"
      title="通知公告"
      row-key="id"
      :columns="columns"
      :request-api="getNoticeList"
      :pagination="true"
    >
      <template #tableHeader>
        <el-button
          v-auth="'system:notice:add'"
          type="primary"
          :icon="CirclePlus"
          @click="openDrawer('新增')"
          >新增公告
        </el-button>
        <el-button
          v-auth="'system:notice:export'"
          type="warning"
          :icon="Download"
          @click="handleExport"
          >导出</el-button
        >
      </template>
      <template #type="scope">
        <el-tag :type="scope.row.type === 'info' ? 'info' : 'primary'" size="small">
          {{ scope.row.type === 'info' ? '通知' : '公告' }}
        </el-tag>
      </template>
      <template #isTop="scope">
        <el-switch
          :model-value="scope.row.isTop"
          @change="(val: string | number | boolean) => handleTop(scope.row, !!val)"
        />
      </template>
      <template #status="scope">
        <el-tag :type="getStatusType(scope.row.status)" size="small">{{
          getStatusText(scope.row.status)
        }}</el-tag>
      </template>
      <template #operation="scope">
        <el-button type="primary" link :icon="View" @click="openDetail(scope.row)">
          查看
        </el-button>
        <el-button
          v-if="scope.row.status !== 1"
          v-auth="'system:notice:edit'"
          type="primary"
          link
          @click="handleStatus(scope.row, 1)"
        >
          发布
        </el-button>
        <el-button
          v-else
          v-auth="'system:notice:edit'"
          type="warning"
          link
          @click="handleStatus(scope.row, 2)"
        >
          下线
        </el-button>
        <el-button
          v-auth="'system:notice:edit'"
          type="primary"
          link
          :icon="EditPen"
          @click="openDrawer('编辑', scope.row)"
        >
          编辑
        </el-button>
        <el-button
          v-auth="'system:notice:delete'"
          type="primary"
          link
          :icon="Delete"
          @click="handleDelNotice(scope.row)"
        >
          删除
        </el-button>
      </template>
    </ProTable>
    <NoticeDrawer ref="drawerRef" />
    <NoticeDetailDialog ref="detailRef" />
  </div>
</template>

<script setup lang="ts" name="noticeManage">
import { ref } from 'vue';
import { Delete, EditPen, CirclePlus, View, Download } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import ProTable from '@/components/ProTable/index.vue';
import {
  getNoticeList,
  addNotice,
  editNotice,
  delNotice,
  changeNoticeStatus,
  changeNoticeTop,
} from '@/api/modules/system';
import { PORT1 } from '@/api/config/servicePort';
import { exportExcel, excelFilename } from '@/utils/export-excel';
import { useHandleData } from '@/hooks/useHandleData';
import type { Notice } from '@/api/interface';
import type { ProTableInstance, ColumnProps } from '@/components/ProTable/interface';
import NoticeDrawer from '@/views/system/noticeManage/components/NoticeDrawer.vue';
import NoticeDetailDialog from '@/views/system/noticeManage/components/NoticeDetailDialog.vue';

const proTable = ref<ProTableInstance>();

const columns: ColumnProps<Notice.NoticeItem>[] = [
  { prop: 'id', label: 'ID' },
  { prop: 'title', label: '标题', minWidth: 200, search: { el: 'input' } },
  {
    prop: 'type',
    label: '类型',
    width: 100,
    search: { el: 'select', props: { placeholder: '请选择类型' } },
    enum: [
      { label: '公告', value: 'notice' },
      { label: '通知', value: 'info' },
    ],
  },
  { prop: 'isTop', label: '置顶', width: 80 },
  {
    prop: 'status',
    label: '状态',
    width: 100,
    search: { el: 'select', props: { placeholder: '请选择状态' } },
    enum: [
      { label: '草稿', value: 0 },
      { label: '已发布', value: 1 },
      { label: '已下线', value: 2 },
    ],
  },
  { prop: 'publisherName', label: '发布人', width: 100 },
  { prop: 'publishTime', label: '发布时间', width: 170 },
  { prop: 'viewCount', label: '浏览数', width: 90 },
  { prop: 'createTime', label: '创建时间', width: 170 },
  { prop: 'operation', label: '操作', width: 260, fixed: 'right' },
];

const drawerRef = ref<InstanceType<typeof NoticeDrawer> | null>(null);
const detailRef = ref<InstanceType<typeof NoticeDetailDialog> | null>(null);

const openDrawer = (title: string, row: Partial<Notice.NoticeItem> = {}) => {
  const rowData = title === '编辑' ? row : { type: 'notice', isTop: false, status: 0 };
  const params = {
    title,
    isView: title === '查看',
    row: rowData,
    api: title === '新增' ? addNotice : title === '编辑' ? editNotice : undefined,
    getTableList: proTable.value?.getTableList,
  };
  drawerRef.value?.acceptParams(params);
};

const openDetail = (row: Notice.NoticeItem) => {
  detailRef.value?.openDialog(row);
};

const handleTop = async (row: Notice.NoticeItem, isTop: boolean) => {
  try {
    await changeNoticeTop(row.id, isTop);
    ElMessage.success(isTop ? '已置顶' : '已取消置顶');
    proTable.value?.getTableList?.();
  } catch {
    ElMessage.error(isTop ? '置顶失败' : '取消置顶失败');
  }
};

const handleStatus = async (row: Notice.NoticeItem, status: number) => {
  try {
    await changeNoticeStatus(row.id, status);
    ElMessage.success(status === 1 ? '发布成功' : '已下线');
    proTable.value?.getTableList?.();
  } catch {
    ElMessage.error(status === 1 ? '发布失败' : '下线失败');
  }
};

const handleDelNotice = async (row: Partial<Notice.NoticeItem>) => {
  await useHandleData(delNotice, row.id, `删除【${row.title}】公告`);
  proTable.value?.getTableList?.();
};

const getStatusType = (status: number): 'info' | 'success' | 'danger' => {
  const map: Record<number, 'info' | 'success' | 'danger'> = {
    0: 'info',
    1: 'success',
    2: 'danger',
  };
  return map[status] ?? 'info';
};

const getStatusText = (status: number): string => {
  const map: Record<number, string> = {
    0: '草稿',
    1: '已发布',
    2: '已下线',
  };
  return map[status] ?? '未知';
};

// 导出列表(携带当前搜索参数,后端遵循数据权限)
const handleExport = () =>
  exportExcel(excelFilename('通知公告'), PORT1 + '/notices/export', proTable.value?.searchParam);
</script>
