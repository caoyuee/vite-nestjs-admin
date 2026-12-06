<template>
  <el-drawer v-model="drawerVisible" size="480px" title="角色授权">
    <div class="trees">
      <TreeFilter
        title="菜单列表(多选)"
        multiple
        label="nameZH"
        data-path="list"
        :request-api="getAllMenuList"
        :default-value="treeFilterValue.ids"
        @change="changeTreeFilter"
      />
      <div class="btn-tree">
        <div class="btn-tree-title">按钮权限(按菜单分组)</div>
        <el-tree
          ref="btnTreeRef"
          :data="btnTreeData"
          show-checkbox
          node-key="key"
          default-expand-all
          :default-checked-keys="defaultChecked"
        />
      </div>
    </div>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="AuthDrawer">
import { ref, reactive } from 'vue';
import { ElMessage, type TreeInstance } from 'element-plus';
import type { Role } from '@/api/interface';
import TreeFilter from '@/components/TreeFilter/index.vue';
import { getAllMenuList, getAuthBtnsList } from '@/api/modules/system';

interface DrawerProps {
  row: Partial<Role.RoleItem>;
  api?: (params: never) => Promise<unknown>;
  getTableList?: () => void;
}

interface BtnTreeNode {
  key: string | number;
  label: string;
  children?: { key: string | number; label: string }[];
}

const drawerVisible = ref(false);
const drawerProps = ref<DrawerProps>({
  row: {},
});
const treeFilterValue = reactive({ ids: [''] });

// 按钮权限树:页面菜单 → 该菜单的按钮权限(key 为 auth ID,提交时只收集按钮节点)
const btnTreeRef = ref<TreeInstance>();
const btnTreeData = ref<BtnTreeNode[]>([]);
const defaultChecked = ref<(string | number)[]>([]);

const loadBtnTree = async (checkedAuthIds: (string | number)[]) => {
  const [menuRes, authRes] = await Promise.all([
    getAllMenuList({ pageNum: 1, pageSize: 500 }),
    getAuthBtnsList({ type: 'button', pageNum: 1, pageSize: 500 }),
  ]);
  const menus = menuRes.data.list ?? [];
  const auths = authRes.data.list ?? [];
  btnTreeData.value = menus
    .filter((m) => m.type === 1)
    .map((m) => ({
      key: `m_${m.id}`,
      label: m.meta?.title || m.name,
      children: auths
        .filter((a) => a.menuId === Number(m.id))
        .map((a) => ({ key: a.id, label: a.name })),
    }))
    .filter((node) => (node.children ?? []).length > 0);
  // 勾选仅存在于树中的 auth id
  const allKeys = new Set(btnTreeData.value.flatMap((n) => n.children!.map((c) => c.key)));
  defaultChecked.value = checkedAuthIds.filter((id) => allKeys.has(id));
};

// 接收父组件传过来的参数
const acceptParams = async (params: DrawerProps) => {
  drawerProps.value = params;
  treeFilterValue.ids = params.row.useMenus!;
  try {
    await loadBtnTree(params.row.authButton ?? []);
  } catch {
    ElMessage.error('按钮权限加载失败');
  }
  drawerVisible.value = true;
};

//菜单权限选择
const changeTreeFilter = (val: string[]) => {
  treeFilterValue.ids = val;
};

// 提交数据（新增/编辑）
const handleSubmit = async () => {
  // 只收集按钮权限节点(数字 key);菜单节点 key 为 'm_x' 前缀,由菜单列表单独管理
  const checked = btnTreeRef.value!.getCheckedKeys().filter((key) => typeof key === 'number');
  const params = {
    id: drawerProps.value.row.id,
    useMenus: treeFilterValue.ids,
    authButton: checked,
  };
  await drawerProps.value.api!(params as never);
  ElMessage.success({ message: '角色授权成功！' });
  drawerProps.value.getTableList!();
  drawerVisible.value = false;
};

defineExpose({
  acceptParams,
});
</script>
<style>
.trees {
  display: flex;
}
.btn-tree {
  flex: 1;
  margin-left: 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  padding: 8px;
  max-height: 480px;
  overflow: auto;
}
.btn-tree-title {
  font-weight: 600;
  margin-bottom: 8px;
}
</style>
