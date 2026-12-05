# 按钮权限完整对齐若依设计

- 日期:2026-12-05
- 状态:已确认
- 范围:auth 挂菜单 + 权限标识种子 + 后端接口级鉴权守卫 + 前端按钮 v-auth + 菜单/授权抽屉改造

## 背景与目标

现状:auth 表(0 条)/role.authButton/auth-permission 查询/前端 v-auth 指令的骨架存在,但 auth 无数据、按钮未挂指令、后端接口不鉴权、v-auth 依赖的 authButtonList 形状断链(后端返回扁平数组,指令按 routeName 分组取值恒空)。本次完整对齐若依:按钮权限挂菜单、接口级强制校验、页面按钮显隐。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 数据模型 | 保留 auth 表,新增 `menuId` 关联所属菜单;menu 表不动;权限标识规范 `模块:实体:动作`(如 `system:user:delete`) |
| 鉴权豁免 | 用户 ID=1 或 admin 角色(与数据权限一致) |
| 挂装饰器范围 | 写操作/导出导入/特殊动作;列表查询不挂(跟菜单可见性走,与若依一致) |
| 前端控制 | 全部系统页面按钮挂 `v-auth`;后端 403 为最终防线 |

## 数据模型

- `auth` 新增列:`menuId Int? @map("menu_id")`(所属菜单;NULL=未挂菜单,如 useTable 表格列权限)
- 权限标识种子(约 39 条,type=button,全部 menuId 关联对应菜单):

| 菜单 | 标识 |
| --- | --- |
| userManage | system:user:add / edit / delete / import / export / resetPwd |
| roleManage | system:role:add / edit / delete / auth |
| menuManage | system:menu:add / edit / delete |
| departmentManage | system:dept:add / edit / delete |
| postManage | system:post:add / edit / delete |
| dictManage | system:dict:add / edit / delete |
| configManage | system:config:add / edit / delete |
| noticeManage | system:notice:add / edit / delete |
| fileManage | system:file:delete / export |
| timingTask | system:task:add / edit / delete |
| operLog / loginLog | system:operlog:clear/export、system:loginlog:clear/export |
| systemLog | system:syslog:clear |
| onlineUser | system:online:forceLogout |
| cacheMonitor | system:cache:delete |

种子经 SQL 初始化(menuId 按 menu.name 关联),不入 git。

## 后端

### PermissionsGuard + 装饰器

- `@RequirePermission('system:user:delete')`:`SetMetadata(PERMISSION_KEY, 标识)`
- `PermissionsGuard`:JWT 通过后取 `request.user`;豁免(ID=1 或 admin 角色);否则按用户角色汇总 authButton ID → 查 auth 表 permission 集合 → 比对,不通过 403「没有操作权限」
- 各模块 controller 对应方法挂装饰器:用户(增/改/删/导入/导出/重置密码)、角色(增/改/删/授权)、菜单(增/改/删)、部门/岗位/字典/参数/公告(增/改/删)、文件(删/导出)、定时任务(增/改/删)、日志(清空/导出)、在线用户(强退)、缓存(删 key)

### current-permissions 增强

`GET /api/system/roles/current-permissions` 响应新增 `authButtonList`:`{ [menuName: string]: string[] }`——按菜单 routeName 分组的权限标识(取自角色 authButton → auth.menuId → menu.name),前端 v-auth 直接可用;既有 `useMenus`/`authButton`/`useProTable` 字段保留不变。

### auth CRUD

`/api/system/permissions` 补 `POST`(新增,含 menuId)、`PUT /:id`、`DELETE /:id`(软删),供菜单管理维护按钮;GET 保留并新增 `menuId` 筛选。

## 前端

- auth store:`authButtonList` 类型改为分组对象(接口形状);v-auth/useAuthButtons 逻辑不变即生效
- 菜单管理抽屉:新增「按钮权限」区块——列出该菜单的按钮(名称/标识/排序),可增删改(调 auth CRUD)
- 角色授权抽屉:权限列表改造为按菜单分组的树形勾选(菜单→按钮两级,选中菜单节点=全选其按钮);保存仍写 role.authButton(auth ID CSV)
- 全部系统页面按钮挂 `v-auth="'标识'"`:用户(新增/导入/导出/绑定/编辑/删除)、角色(新增/导出/授权/编辑/删除)、菜单/部门/岗位/字典/参数/公告(新增/编辑/删除)、文件(删除/导出)、三类日志(清空/导出)、定时任务(增改删)、在线用户(强退)、缓存监控(删 key)

## 边界

- 受限角色调用未授权接口 → 403(前端 axios 统一提示后端 message)
- v-auth 只做显示控制,安全由后端守卫保证(两层)
- 权限校验每请求 2-3 次小查询,管理接口低频可接受;后续可加缓存
- 既有 58 条菜单不动;种子按 menu.name 关联,菜单改名需同步权限标识(文档注明)

## 测试方案

- PermissionsGuard 单测(admin 豁免/无权限 403/有权限放行);auth CRUD 单测;getRoleInfo 分组单测
- 全量 check/build/test;E2E:造受限角色(仅 system:user:edit)→ 登录 → 删除用户 403、编辑用户放行;菜单管理增删按钮
