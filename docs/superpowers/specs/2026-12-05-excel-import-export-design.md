# Excel 导入导出设计

- 日期:2026-12-05
- 状态:已确认
- 范围:exceljs 依赖引入 + 通用导出工具 + 用户导入(全回滚)+ 全部列表导出 + 前端导出按钮与导入对话框

## 背景与目标

对齐若依的 Excel 能力:全部列表支持导出 xlsx,用户管理支持模板下载与批量导入。导出遵循数据权限(与列表所见一致)。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 依赖 | 新增 `exceljs`(纯 JS,无原生编译,唯一新依赖,已获用户确认) |
| 覆盖范围 | 用户(导入+导出+模板下载)+ 角色/登录日志/操作日志/公告/文件记录(导出),共 7 个新接口 |
| 导入语义 | 全部回滚:任一行校验失败则整体不入库,返回全部错误行明细 |
| 响应格式 | 二进制流直写,新增 `@SkipResponse()` 装饰器,ResponseInterceptor 检测到即跳过 JSON 包装 |

## 接口契约(均需登录)

| 接口 | 说明 |
| --- | --- |
| `POST /api/system/users/export` | 用户导出,body 复用 UserListQueryDto |
| `POST /api/system/users/import-template` | 下载导入模板(两个 sheet:示例数据 + 填写说明) |
| `POST /api/system/users/import` | 用户批量导入,multipart `file`,xlsx ≤5MB ≤1000 行 |
| `POST /api/system/roles/export` | 角色导出 |
| `POST /api/system/logs/login/export` / `logs/operation/export` | 登录/操作日志导出 |
| `POST /api/system/notices/export` | 公告导出 |
| `POST /api/system/files/export` | 文件记录导出 |

导出接口用 `@Res()` 直写 `Content-Disposition`(filename* RFC 5987 支持中文),`@SkipResponse()` 语义化声明。文件名形如 `用户列表_20261205.xlsx`。

## 核心实现

### ExcelService(common/services)

- `exportToBuffer(columns, rows, sheetName)`:列定义驱动(`{ header, key, width?, formatter? }`),内部 exceljs Workbook → Buffer
- `readWorksheetRows(buffer)`:读首个 worksheet,首行作表头,返回 `Record<表头, cellValue>[]`,供导入校验

### 导出与数据权限联动

各域导出方法复用列表查询的 where 构建(含 DataScopeService 过滤),`findMany` 不分页(上限 10 万行)。用户导出复用部门/岗位/角色名映射;角色导出含数据权限列(1-5 转中文)。

### 用户导入(全回滚)

1. 表头映射列:用户名* / 姓名* / 部门ID* / 初始密码 / 手机 / 邮箱 / 角色ID(CSV)
2. 前置校验:必填完整;部门全部存在;用户名库内唯一(`findMany in` 一次查)+ 表内唯一;密码非空时 ≥6 位,为空用默认 `123456`
3. 任一行失败 → `BadRequestException`,message 携带全部错误行(`第N行:原因`),整体不入库
4. 全部通过 → `prisma.$transaction(createMany)` 一次入库,返回 `{ success: n }`
5. 第一期仅新增,不按用户名更新(模板说明注明);bcrypt 加密与其他创建路径一致

## 前端

- `src/utils/export-excel.ts`:`exportExcel(filename, url, params)` → `http.download` → blob → 隐藏 a 标签下载
- 6 个列表页(用户/角色/公告/文件/登录日志/操作日志)`#tableHeader` 插槽加「导出」按钮,携带当前搜索参数
- 用户管理页「导入」按钮 + `ImportDialog.vue`(el-upload 拖拽 xlsx、模板下载链接、错误明细展示、成功后刷新列表)
- api/modules:各域 `exportXxx`、`importUsers`、`getImportTemplate`(POST blob / FormData)

## 边界与安全

- 导入文件校验:.xlsx 扩展名 + mimetype,5MB / 1000 行上限;导入角色 ID 不存在 → 该行报错(全回滚)
- 导出/导入接口均在对应模块守卫之下;导出遵循数据权限;操作日志拦截器覆盖导入(@OperationLog('用户管理'))
- 空列表导出:仍生成仅表头的文件

## 测试方案

- `excel.service.spec.ts`:exportToBuffer 生成 buffer 回读验证表头/行数/formatter;readWorksheetRows 解析
- `user.service.spec.ts` 补导入用例:用户名重复(库内/表内)、部门不存在、密码缺省、全回滚(createMany 未调用)、成功路径
- 导出 scope 断言:user.service 导出方法接收 userId 并传入 resolveScope
- 全量 check/build/test 前后端
- 人工联调项:真实 xlsx 上传下载、中文文件名、错误明细展示、导入后列表刷新
