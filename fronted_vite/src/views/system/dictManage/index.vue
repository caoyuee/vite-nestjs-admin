<template>
  <div class="dict-page">
    <!-- 左侧：字典类型 -->
    <div class="dict-left card">
      <div class="dict-left-header">
        <span class="dict-title">字典类型</span>
        <el-button
          v-auth="'system:dict:add'"
          type="primary"
          :icon="CirclePlus"
          @click="openTypeDrawer('新增')"
          >新增类型</el-button
        >
      </div>
      <div v-if="types.length === 0" class="dict-empty">暂无字典类型</div>
      <ul v-else class="dict-type-list">
        <li
          v-for="item in types"
          :key="item.id"
          class="dict-type-item"
          :class="{ active: selectedType?.id === item.id }"
          @click="selectType(item)"
        >
          <span class="type-name">{{ item.name }}</span>
          <span class="type-code">{{ item.dictType }}</span>
          <span class="type-ops">
            <el-button
              type="primary"
              link
              :icon="EditPen"
              @click.stop="openTypeDrawer('编辑', item)"
            >
            </el-button>
            <el-button type="primary" link :icon="Delete" @click.stop="handleDelType(item)">
            </el-button>
          </span>
        </li>
      </ul>
    </div>

    <!-- 右侧：选中类型的键值对 -->
    <div class="dict-right card">
      <ProTable
        ref="dataTableRef"
        :title="selectedType ? `${selectedType.name} - 键值对` : '键值对'"
        row-key="id"
        :columns="dataColumns"
        :request-api="getDataList"
        :pagination="true"
        :request-auto="false"
        :search-col="{ xs: 1, sm: 1, md: 1, lg: 1, xl: 1 }"
      >
        <template #tableHeader>
          <el-button
            v-if="selectedType"
            v-auth="'system:dict:add'"
            type="primary"
            :icon="CirclePlus"
            @click="openDataDrawer('新增')"
            >新增键值对</el-button
          >
        </template>
        <template #tag="scope">
          <el-tag :type="getTagType(scope.row.tag)">{{ scope.row.tag }}</el-tag>
        </template>
        <template #status="scope">
          <el-tag :type="scope.row.status === 1 ? 'success' : 'danger'" size="small">
            {{ scope.row.status === 1 ? '启用' : '禁用' }}
          </el-tag>
        </template>
        <template #operation="scope">
          <el-button
            v-auth="'system:dict:edit'"
            type="primary"
            link
            :icon="EditPen"
            @click="openDataDrawer('编辑', scope.row)"
          >
            编辑
          </el-button>
          <el-button
            v-auth="'system:dict:delete'"
            type="primary"
            link
            :icon="Delete"
            @click="handleDelData(scope.row)"
          >
            删除
          </el-button>
        </template>
      </ProTable>
    </div>

    <DictTypeDrawer ref="typeDrawerRef" />
    <DictDataDrawer ref="dataDrawerRef" />
  </div>
</template>

<script setup lang="ts" name="dictManage">
import { ref, onMounted } from 'vue';
import { Delete, EditPen, CirclePlus } from '@element-plus/icons-vue';
import ProTable from '@/components/ProTable/index.vue';
import {
  getDictTypeList,
  addDictType,
  editDictType,
  delDictType,
  getDictDataList,
  addDictData,
  editDictData,
  delDictData,
} from '@/api/modules/system';
import { useHandleData } from '@/hooks/useHandleData';
import type { DictType, DictData } from '@/api/interface';
import type { ProTableInstance, ColumnProps, SearchParam } from '@/components/ProTable/interface';
import DictTypeDrawer from '@/views/system/dictManage/components/DictTypeDrawer.vue';
import DictDataDrawer from '@/views/system/dictManage/components/DictDataDrawer.vue';

const types = ref<DictType.DictTypeItem[]>([]);
const selectedType = ref<DictType.DictTypeItem | null>(null);
const dataTableRef = ref<ProTableInstance>();
const typeDrawerRef = ref<InstanceType<typeof DictTypeDrawer> | null>(null);
const dataDrawerRef = ref<InstanceType<typeof DictDataDrawer> | null>(null);

const loadTypes = async () => {
  const result = await getDictTypeList({ pageNum: 1, pageSize: 999 });
  types.value = result.data.list ?? [];
  if (types.value.length > 0) {
    selectType(types.value[0]);
  } else {
    selectedType.value = null;
  }
};

const selectType = (item: DictType.DictTypeItem) => {
  selectedType.value = item;
  // 切换类型时重置到第一页并重新加载数据（reset 内部会调用 getTableList）
  dataTableRef.value?.reset?.();
};

const getDataList = (params: SearchParam) => {
  if (!selectedType.value) {
    return Promise.resolve({
      data: { list: [], total: 0, pageNum: params.pageNum || 1, pageSize: params.pageSize || 10 },
    });
  }
  return getDictDataList({
    ...params,
    dictType: selectedType.value.dictType,
  } as DictData.QueryDictData);
};

const openTypeDrawer = (title: string, row: Partial<DictType.DictTypeItem> = {}) => {
  const rowData = title === '编辑' ? row : { status: 1 };
  typeDrawerRef.value?.acceptParams({
    title,
    isView: title === '查看',
    row: rowData,
    api: title === '新增' ? addDictType : title === '编辑' ? editDictType : undefined,
    getTableList: loadTypes,
  });
};

const handleDelType = async (row: Partial<DictType.DictTypeItem>) => {
  await useHandleData(delDictType, row.id, `删除【${row.name}】字典类型`);
  await loadTypes();
};

const openDataDrawer = (title: string, row: Partial<DictData.DictDataItem> = {}) => {
  const rowData =
    title === '编辑'
      ? row
      : { dictType: selectedType.value?.dictType || '', tag: 'info', status: 1 };
  dataDrawerRef.value?.acceptParams({
    title,
    isView: title === '查看',
    row: rowData,
    api: title === '新增' ? addDictData : title === '编辑' ? editDictData : undefined,
    getTableList: () => dataTableRef.value?.getTableList?.(),
  });
};

const handleDelData = async (row: Partial<DictData.DictDataItem>) => {
  await useHandleData(delDictData, row.id, `删除【${row.label}】字典数据`);
  dataTableRef.value?.getTableList?.();
};

const getTagType = (tag: string): 'primary' | 'success' | 'info' | 'warning' | 'danger' => {
  const tagTypes: ('primary' | 'success' | 'info' | 'warning' | 'danger')[] = [
    'primary',
    'success',
    'info',
    'warning',
    'danger',
  ];
  return tagTypes.includes(tag as never) ? (tag as never) : 'info';
};

const dataColumns: ColumnProps<DictData.DictDataItem>[] = [
  { prop: 'id', label: 'ID' },
  { prop: 'label', label: '显示文本', search: { el: 'input' } },
  { prop: 'value', label: '实际值', search: { el: 'input' } },
  { prop: 'tag', label: '标签类型' },
  { prop: 'sort', label: '排序' },
  {
    prop: 'status',
    label: '状态',
    search: { el: 'select', props: { placeholder: '请选择状态' } },
    enum: [
      { label: '启用', value: 1 },
      { label: '禁用', value: 0 },
    ],
  },
  { prop: 'operation', label: '操作', width: 160, fixed: 'right' },
];

onMounted(loadTypes);
</script>

<style scoped lang="scss">
.dict-page {
  display: flex;
  gap: 16px;
  height: 100%;

  .dict-left {
    width: 320px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    padding: 16px;
    overflow-y: auto;

    .dict-left-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;

      .dict-title {
        font-size: 16px;
        font-weight: 600;
      }
    }

    .dict-empty {
      color: var(--el-text-color-secondary);
      text-align: center;
      padding: 24px 0;
    }

    .dict-type-list {
      margin: 0;
      padding: 0;
      list-style: none;

      .dict-type-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 8px;
        border-radius: 6px;
        cursor: pointer;
        transition: background-color 0.2s;

        &:hover {
          background-color: var(--el-fill-color-light);
        }

        &.active {
          background-color: var(--el-color-primary-light-9);
          color: var(--el-color-primary);
        }

        .type-name {
          font-weight: 500;
          white-space: nowrap;
        }

        .type-code {
          flex: 1;
          font-size: 12px;
          color: var(--el-text-color-secondary);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .type-ops {
          display: flex;
          gap: 4px;
        }
      }
    }
  }

  .dict-right {
    flex: 1;
    padding: 16px;
    min-width: 0;
  }
}
</style>
