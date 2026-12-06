<template>
  <el-drawer
    v-model="drawerVisible"
    :destroy-on-close="true"
    size="500px"
    :title="`${drawerProps.title}用户`"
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
      <el-form-item label="排序" prop="index">
        <el-input v-model="drawerProps.row!.index" placeholder="请填写排序" clearable></el-input>
      </el-form-item>
      <el-form-item label="类型" prop="type">
        <el-radio-group v-model="drawerProps.row!.type" @change="updateRules">
          <el-radio :value="0">分组</el-radio>
          <el-radio :value="1">页面</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="路由地址" prop="path">
        <el-input v-model="drawerProps.row!.path" placeholder="请填写路由地址" clearable></el-input>
      </el-form-item>
      <el-form-item label="路由名称" prop="name">
        <el-input v-model="drawerProps.row!.name" placeholder="请填写路由名称" clearable></el-input>
      </el-form-item>
      <el-form-item label="重定向地址" prop="redirect">
        <el-input
          v-model="drawerProps.row!.redirect"
          placeholder="分组菜单可填,用于点击分组时跳转"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item v-if="drawerProps.row!.type === 1" label="组件地址" prop="component">
        <el-input
          v-model="drawerProps.row!.component"
          placeholder="请填写组件地址(分组菜单无组件)"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item label="菜单状态" prop="status">
        <el-radio-group v-model="drawerProps.row!.status">
          <el-radio :value="true">正常</el-radio>
          <el-radio :value="false">禁用</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="菜单元数据">
        <el-form
          ref="ruleFormMeta"
          label-width="90px"
          :rules="metaRules"
          :disabled="drawerProps.isView"
          :model="drawerProps.row!.meta"
          :hide-required-asterisk="drawerProps.isView"
        >
          <el-form-item label="图标名" prop="icon">
            <el-select
              v-model="drawerProps.row!.meta!.icon"
              placeholder="可不选,非必填"
              style="width: 240px"
              clearable
              filterable
            >
              <el-option v-for="(item, index) in iconOptions" :key="index" :value="item.key">
                <el-icon><component :is="item.icon"></component></el-icon>
                <span style="margin-left: 8px">{{ item.key }}</span>
              </el-option>
            </el-select>
          </el-form-item>
          <el-form-item label="菜单名" prop="title">
            <el-input
              v-model="drawerProps.row!.meta!.title"
              placeholder="请填写页面或组件名称"
              clearable
            ></el-input>
          </el-form-item>
          <el-form-item label="链接名" prop="isLink">
            <el-input
              v-model="drawerProps.row!.meta!.isLink"
              placeholder="请填写链接名称"
              clearable
            ></el-input>
          </el-form-item>
          <el-form-item label="高亮" prop="activeMenu">
            <el-input
              v-model="drawerProps.row!.meta!.activeMenu"
              placeholder="请填写高亮菜单"
              clearable
            ></el-input>
          </el-form-item>
          <el-form-item label="隐藏" prop="isHide">
            <el-radio-group v-model="drawerProps.row!.meta!.isHide">
              <el-radio :value="true">是</el-radio>
              <el-radio :value="false">否</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="全屏" prop="isFull">
            <el-radio-group v-model="drawerProps.row!.meta!.isFull">
              <el-radio :value="true">是</el-radio>
              <el-radio :value="false">否</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="固定" prop="isAffix">
            <el-radio-group v-model="drawerProps.row!.meta!.isAffix">
              <el-radio :value="true">是</el-radio>
              <el-radio :value="false">否</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="缓存" prop="isKeepAlive">
            <el-radio-group v-model="drawerProps.row!.meta!.isKeepAlive">
              <el-radio :value="true">是</el-radio>
              <el-radio :value="false">否</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-form>
      </el-form-item>
      <!-- 按钮权限管理(仅编辑已有菜单时可用,新增先保存菜单再维护) -->
      <el-form-item v-if="rowId" label="按钮权限">
        <div class="btn-perm-box">
          <el-table :data="btnList" size="small" border>
            <el-table-column prop="name" label="名称" min-width="90" />
            <el-table-column prop="permission" label="标识" min-width="150" show-overflow-tooltip />
            <el-table-column label="操作" width="70">
              <template #default="scope">
                <el-button type="danger" link size="small" @click="handleDelBtn(scope.row)"
                  >删除</el-button
                >
              </template>
            </el-table-column>
          </el-table>
          <div class="btn-perm-add">
            <el-input
              v-model="btnForm.name"
              size="small"
              placeholder="按钮名称"
              style="width: 110px"
            />
            <el-input
              v-model="btnForm.permission"
              size="small"
              placeholder="标识:模块:实体:动作"
              style="width: 180px"
            />
            <el-button
              type="primary"
              size="small"
              :disabled="!btnForm.name || !btnForm.permission"
              @click="handleAddBtn"
              >添加</el-button
            >
          </div>
        </div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="drawerVisible = false">取消</el-button>
      <el-button v-show="!drawerProps.isView" type="primary" @click="handleSubmit">确定</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts" name="MenuDrawer">
import { ref, reactive } from 'vue';
import { ElMessage, type FormInstance } from 'element-plus';
import type { Menu } from '@/api/interface';
import { getAuthBtnsList, createAuth, deleteAuth } from '@/api/modules/system';
import type { Auth } from '@/api/interface';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
const iconOptions = Object.entries(ElementPlusIconsVue).map(([key, icon]) => ({ key, icon }));
const rules = reactive({
  index: [{ required: true, message: '请上填写排序' }],
  type: [{ required: true, message: '请选择类型' }],
  path: [{ required: true, message: '请填写路由路径' }],
  name: [{ required: true, message: '请填写名称' }],
  component: [{ required: true, message: '请填写组件路径' }],
  redirect: [{ required: false, message: '请填写重定向路径' }],
  status: [{ required: true, message: '请选择状态' }],
});
const metaRules = reactive({
  icon: [{ required: false, message: '请输入图标名称' }],
  title: [{ required: true, message: '请输入页面或分组名称' }],
  isLink: [{ required: false, message: '请填写链接' }],
  isHide: [{ required: false, message: '请选择是否隐藏' }],
  isFull: [{ required: false, message: '请选择是否是全屏页面' }],
  isAffix: [{ required: false, message: '请选择是否固定' }],
  isKeepAlive: [{ required: false, message: '请选择是否缓存' }],
  activeMenu: [{ required: false, message: '请输入激活菜单' }],
});

interface DrawerProps {
  title: string;
  isView: boolean;
  row: Partial<Menu.MenuTreeItem>;
  api?: (params: never) => Promise<unknown>;
  getTableList?: () => void;
}

const drawerVisible = ref(false);
const drawerProps = ref<DrawerProps>({
  isView: false,
  title: '',
  row: {},
});

// 接收父组件传过来的参数
// 按钮权限管理(编辑已有菜单时)
const rowId = ref<number | null>(null);
const btnList = ref<Auth.AuthDataList[]>([]);
const btnForm = reactive({ name: '', permission: '' });

const loadBtnList = async () => {
  if (!rowId.value) return;
  const result = await getAuthBtnsList({ menuId: rowId.value, pageNum: 1, pageSize: 100 });
  btnList.value = result.data.list ?? [];
};

const handleAddBtn = async () => {
  await createAuth({ name: btnForm.name, permission: btnForm.permission, menuId: rowId.value! });
  ElMessage.success('按钮权限已添加');
  btnForm.name = '';
  btnForm.permission = '';
  loadBtnList();
};

const handleDelBtn = async (row: Record<string, unknown>) => {
  await deleteAuth(String(row.id));
  ElMessage.success('按钮权限已删除');
  loadBtnList();
};

const acceptParams = (params: DrawerProps) => {
  drawerProps.value = params;
  rowId.value = params.row.id ? Number(params.row.id) : null;
  btnList.value = [];
  btnForm.name = '';
  btnForm.permission = '';
  if (rowId.value) loadBtnList().catch(() => ElMessage.error('按钮权限加载失败'));
  // 按当前类型初始化组件地址的必填规则(编辑分组/新增分组时不必填)
  updateRules();
  drawerVisible.value = true;
};

// 根据类型动态更新校验规则
const updateRules = () => {
  if (drawerProps.value.row.type === 1) {
    rules.component[0]!.required = true;
  } else {
    rules.component[0]!.required = false;
  }
};
// 提交数据（新增/编辑）
const ruleFormMeta = ref<FormInstance>();
const ruleFormRef = ref<FormInstance>();
const handleSubmit = () => {
  const dispatchValidate = new Promise<void>((resolve, reject) => {
    ruleFormMeta.value!.validate((valid) => {
      if (valid) {
        resolve();
      } else {
        reject(new Error('错误'));
      }
    });
  });

  // 校验表单二
  const formValidate = new Promise<void>((resolve, reject) => {
    ruleFormRef.value!.validate((valid) => {
      if (valid) {
        resolve();
      } else {
        reject(new Error('错误'));
      }
    });
  });

  // Promise.all统一处理
  Promise.all([dispatchValidate, formValidate])
    .then(async () => {
      // 规整 meta 可选文本字段:图标等清空后为 undefined,JSON 序列化会丢键,
      // 导致后端合并 meta 时保留旧值;显式传空串才能把图标清掉
      const meta = drawerProps.value.row.meta;
      if (meta) {
        meta.icon = meta.icon ?? '';
        meta.isLink = meta.isLink ?? '';
        meta.activeMenu = meta.activeMenu ?? '';
      }
      // 调用接口
      try {
        await drawerProps.value.api!(drawerProps.value.row as never);
        ElMessage.success({ message: `${drawerProps.value.title}菜单成功！` });
        drawerProps.value.getTableList!();
        drawerVisible.value = false;
      } catch (error) {
        console.log(error);
      }
    })
    .catch((_error) => {});
};

defineExpose({
  acceptParams,
});
</script>

<style scoped>
.btn-perm-box {
  width: 100%;
}
.btn-perm-add {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
</style>
