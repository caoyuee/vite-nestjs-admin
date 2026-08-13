# 两级字典重构设计

- 日期:2026-08-13
- 状态:已确认
- 范围:字典模块重构为"类型 + 数据"两级结构,彻底移除旧扁平表

## 背景与目标

当前字典为扁平单表(`dictionary`,一行 = 一个键值对),`dictType` 仅作筛选标签,没有"一个字典包含多个键值对"的分组管理概念。用户确认改造为标准两级字典结构(如若依):字典类型表 + 字典数据表,前端左侧类型列表 + 右侧该类型下键值对列表。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 表结构 | 新建两张表:字典类型表 + 字典数据表 |
| 前端交互 | 左侧类型列表 + 右侧选中类型的键值对列表(双栏) |
| 旧表处置 | 彻底删除旧 `dictionary` 表(移除模型、重写页面/接口) |
| 接口路由 | 分开前缀:类型 `/api/system/dict-types`、数据 `/api/system/dict-data` |
| 读取接口 | 保留 `GET /api/system/dict-data/type/:dictType`(启用状态键值对,供下拉/标签) |

## 数据库设计

`prisma/schema.prisma`:

```prisma
model DictType {
  id         Int       @id @default(autoincrement())
  name       String    @db.VarChar(100)
  dictType   String    @unique @db.VarChar(100)
  status     Int       @default(1)
  remark     String?   @db.VarChar(500)
  createTime DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("dict_type")
}

model DictData {
  id         Int       @id @default(autoincrement())
  dictType   String    @db.VarChar(100)
  label      String    @db.VarChar(100)
  value      String    @db.VarChar(100)
  tag        String    @default("info") @db.VarChar(20)
  sort       Int       @default(0)
  status     Int       @default(1)
  createTime DateTime? @default(now()) @map("create_time") @db.DateTime(6)
  updateTime DateTime? @updatedAt @map("update_time") @db.DateTime(6)
  deleteTime DateTime? @map("delete_time") @db.Timestamp(6)

  @@map("dict_data")
}
```

移除 `Dictionary` 模型(旧扁平表)。

字段说明:
- `DictType.dictType`:类型编码,唯一(如 `sys_user_sex`)
- `DictData.dictType`:关联类型编码(普通字段,不建 Prisma relation,与 departmentId 风格一致)
- `DictData.tag`:前端标签类型(success/info/warning/danger),默认 info
- `status`:`0`=禁用 `1`=启用

## 后端设计

模块 `src/modules/dictionary/` 重写,拆为类型与数据两个 controller/service。

### DTO

类型:
- `create-dict-type.dto.ts`:`name`(必填)、`dictType`(必填)、`status`(可选,默认 1)、`remark`(可选)
- `update-dict-type.dto.ts`:手动声明全可选字段(无默认值)
- `dict-type-list-query.dto.ts`:`pageNum`/`pageSize` + `name`/`dictType`/`status` 筛选

数据:
- `create-dict-data.dto.ts`:`dictType`(必填)、`label`(必填)、`value`(必填)、`tag`(可选,默认 info)、`sort`(可选,默认 0)、`status`(可选,默认 1)
- `update-dict-data.dto.ts`:手动声明全可选字段(无默认值)
- `dict-data-list-query.dto.ts`:`dictType`(必填)、`pageNum`/`pageSize` + `label`/`value`/`status` 筛选

### Controller

类型 `/api/system/dict-types`(`@UseGuards(JwtAuthGuard)`):
- `GET /` 列表分页
- `GET /:id` 详情
- `POST /` 创建(dictType 唯一校验)
- `PUT /:id` 编辑(仅允许修改 name/status/remark;**dictType 编码创建后不可修改**,避免 DictData 孤儿数据)
- `DELETE /:id` 删除(该类型下存在数据时 `BadRequestException('该字典类型下存在数据，不能删除')`)

数据 `/api/system/dict-data`(`@UseGuards(JwtAuthGuard)`):
- `GET /` 列表分页(按 `dictType` 必填筛选)
- `GET /:id` 详情
- `POST /` 创建
- `PUT /:id` 编辑
- `DELETE /:id` 删除(软删除)
- `GET /type/:dictType` 读取(启用状态 `status=1` + 未删除,按 sort 排序;供下拉/标签)

写操作加 `@OperationLog('字典管理')`。统一响应 `{code, message, data}`,分页 `{list, total, pageNum, pageSize}`。

### Service

- `DictTypeService`:类型 CRUD + dictType 唯一(含软删行,避免 P2002)+ **dictType 编码不可修改** + 删除引用校验(`DictData` 存在未删除数据时拒绝)
- `DictDataService`:数据 CRUD + label/value 非空校验(由 DTO 保证)+ 按类型读取

### 模块注册

`dictionary.module.ts` 注册两个 controller/service;`app.module.ts` 保持 `DictionaryModule` 注册不变(模块名不变)。

## 前端设计

### API 与类型

`api/interface` 新增:
- `DictType` 命名空间:`BaseDictType`(name/dictType/status/remark)、`QueryDictType`、`CreateDictType`、`UpdateDictType`(含 id)、`DictTypeItem`(含 id/createTime/updateTime)
- `DictData` 命名空间:`BaseDictData`(dictType/label/value/tag/sort/status)、`QueryDictData`(必含 dictType)、`CreateDictData`、`UpdateDictData`(含 id)、`DictDataItem`(含 id/createTime/updateTime)
- 移除旧的 `Dictionary` 命名空间

`api/modules/system.ts`:
- 类型:`getDictTypeList`、`addDictType`、`editDictType`、`delDictType`(前缀 `/dict-types`)
- 数据:`getDictDataList`、`addDictData`、`editDictData`、`delDictData`、`getDictDataByType`(前缀 `/dict-data`)
- 移除旧 `getDictionaryList`/`addDictionary`/`editDictionary`/`delDictionary`/`getDictionaryByType`

### 管理端页面 `views/system/dictManage/` 重写为双栏

- `index.vue`:左右布局
  - 左侧:字典类型卡片
    - 类型列表(展示 name + dictType + 状态,点击选中高亮)
    - 顶部"新增类型"按钮 → DictTypeDrawer
    - 类型操作:编辑、删除(有数据时后端返回 400 提示)
    - 默认选中第一个类型
  - 右侧:选中类型的键值对列表(ProTable)
    - 顶部显示当前类型名 + "新增键值对"按钮
    - 列:label、value、tag(el-tag)、排序、状态(el-tag)、操作(编辑/删除)
    - `requestApi` 传 `getDictDataList` 且 params 带当前 `dictType`
- `components/DictTypeDrawer.vue`:新增/编辑类型(name、dictType、status、remark)
- `components/DictDataDrawer.vue`:新增/编辑键值对(label、value、tag select、sort、status);dictType 由选中类型自动带入

### 菜单

- 保持字典管理菜单(id 65)不变,component 仍指向 `/system/dictManage/index`(重写后的双栏页面),admin 角色 useMenus 不变。

## 验证计划

- 后端:`pnpm check`、`pnpm build`、`pnpm prisma:push`、`pnpm prisma:generate`、`pnpm test`
- 前端:`pnpm check`、`pnpm build`
- 单元测试(DictTypeService/DictDataService,mock PrismaService):
  - 类型 dictType 唯一冲突、删除引用校验
  - 数据 CRUD、按类型读取仅启用状态
- 接口冒烟:
  1. 创建类型 → 列表可见
  2. 重复 dictType → 400
  3. 创建该类型下多个键值对 → 按 dictType 列表可见
  4. 删除有数据的类型 → 400;删空类型 → 成功
  5. `GET /dict-data/type/:dictType` 仅返回启用项且按 sort 排序
  6. 软删除数据后列表不可见
  7. 旧 `/api/system/dictionaries` 接口不再存在(404)
- 人工联调:前端左侧类型 + 右侧键值对双栏交互、增删改查、下拉读取

## 边界与不做的事

- 不做字典导入导出
- 不做类型下数据的分页以外的批量操作
- 不做缓存(读取接口每次查库,数据量小)
- 不做类型与数据的外键约束(与 departmentId 风格一致,应用层校验)
- 不做旧接口兼容(彻底删除)
