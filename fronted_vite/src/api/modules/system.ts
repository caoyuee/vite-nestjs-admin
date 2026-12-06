import type {
  ResPage,
  Menu,
  SystemUser,
  Role,
  Auth,
  System,
  Department,
  Post,
  Notice,
  Config,
  DictType,
  DictData,
  Task,
  Monitor,
  Upload,
  Online,
  Cache,
  Dashboard,
} from '@/api/interface/index';
import { PORT1 } from '@/api/config/servicePort';
import http from '@/api';

/**
 * @name 系统管理模块
 */

// 获取用户菜单列表
export const getMenuList = (params: Menu.QueryMenuList) => {
  return http.get<Menu.MenuTreeItem[]>(PORT1 + `/menus/current`, params);
};

// 获取所有菜单
export const getAllMenuList = (params: Menu.QueryMenuList) => {
  return http.get<ResPage<Menu.MenuTreeItem>>(PORT1 + `/menus`, params);
};
// 获取所有权限按钮
export const getAuthBtnsList = (params: {
  type?: string;
  menuId?: number;
  pageNum?: number;
  pageSize?: number;
}) => {
  return http.get<ResPage<Auth.AuthDataList>>(PORT1 + `/permissions`, params);
};
// 新增菜单
export const addMenu = (data: Menu.CreateMenu) => {
  return http.post<void>(PORT1 + `/menus`, data);
};
// 编辑菜单
export const editMenu = (data: Menu.UpdateMenu) => {
  return http.put<void>(PORT1 + `/menus/${data.id}`, data);
};
// 删除菜单
export const delMenu = (id: number | string) => {
  return http.delete<void>(PORT1 + `/menus/${id}`);
};

// 用户列表
export const getSystemUserList = (params: SystemUser.QueryUser) => {
  return http.get<ResPage<SystemUser.UserItem>>(PORT1 + `/users`, params);
};
// 新增用户
export const createSystemUser = (data: SystemUser.CreateUser) => {
  return http.post<void>(PORT1 + `/users`, data);
};
// 编辑用户
export const updateSystemUser = (data: Partial<SystemUser.UpdateUser>) => {
  return http.put<void>(PORT1 + `/users/${data.id}`, data);
};
// 删除用户
export const deleteSystemUser = (id: number | string) => {
  return http.delete<void>(PORT1 + `/users/${id}`);
};
// 更新当前登录用户资料（个人中心）
export const updateProfile = (data: SystemUser.UpdateProfile) => {
  return http.put<void>(PORT1 + `/users/me`, data);
};

//角色列表
export const getRoleList = (params: Role.QueryRole) => {
  return http.get<ResPage<Role.RoleItem>>(PORT1 + `/roles`, params);
};
//新增角色
export const addRole = (data: Role.BaseRole) => {
  return http.post<void>(PORT1 + `/roles`, data);
};
//角色授权
export const authRole = (data: Role.AuthData) => {
  return http.put<void>(PORT1 + `/roles/${data.id}/permissions`, data);
};
// 编辑角色
export const editRole = (data: Partial<Role.UpdateRole>) => {
  return http.put<void>(PORT1 + `/roles/${data.id}`, data);
};
// 删除角色
export const delRole = (id: number | string) => {
  return http.delete<void>(PORT1 + `/roles/${id}`);
};
//修改密码
export const resetPassword = (data: Role.ResetPassword) => {
  return http.put<void>(PORT1 + `/users/me/reset-password`, data);
};

// 获取系统日志（类型从 @/api/interface/index 的 System 命名空间导入）
export const getSystemLogs = (params: System.LogParams) => {
  return http.get<System.LogResponse>(PORT1 + `/logs`, params);
};

// 清空日志
// @param params 清理参数，支持 startTime, endTime, level, keyword
// 不传参默认清除所有日志
export const clearSystemLogs = (params?: System.ClearLogsParams) => {
  return http.delete<{ deletedCount: number; deletedFiles: string[]; retainedFiles: string[] }>(
    PORT1 + `/logs`,
    params,
  );
};

// 登录日志列表
export const getLoginLogs = (params: System.LoginLogParams) => {
  return http.get<ResPage<System.LoginLogItem>>(PORT1 + `/logs/login`, params);
};

// 清空登录日志
export const clearLoginLogs = () => {
  return http.delete<void>(PORT1 + `/logs/login`);
};

// 操作日志列表
export const getOperationLogs = (params: System.OperationLogParams) => {
  return http.get<ResPage<System.OperationLogItem>>(PORT1 + `/logs/operation`, params);
};

// 清空操作日志
export const clearOperationLogs = () => {
  return http.delete<void>(PORT1 + `/logs/operation`);
};

//部门列表
export const getDepartmentList = (params: Department.QueryDepartment) => {
  return http.get<ResPage<Department.DepartmentItem>>(PORT1 + `/departments`, params);
};
//部门详情
export const getDepartmentDetail = (id: number | string) => {
  return http.get<Department.DepartmentItem>(PORT1 + `/departments/${id}`);
};
//新增部门
export const addDepartment = (data: Department.CreateDepartment) => {
  return http.post<void>(PORT1 + `/departments`, data);
};
//编辑部门
export const editDepartment = (data: Partial<Department.UpdateDepartment>) => {
  return http.put<void>(PORT1 + `/departments/${data.id}`, data);
};
//删除部门
export const delDepartment = (id: number | string) => {
  return http.delete<void>(PORT1 + `/departments/${id}`);
};

//岗位列表
export const getPostList = (params: Post.QueryPost) => {
  return http.get<ResPage<Post.PostItem>>(PORT1 + `/posts`, params);
};
//新增岗位
export const addPost = (data: Post.CreatePost) => {
  return http.post<void>(PORT1 + `/posts`, data);
};
//编辑岗位
export const editPost = (data: Post.UpdatePost) => {
  return http.put<void>(PORT1 + `/posts/${data.id}`, data);
};
//删除岗位
export const delPost = (id: number | string) => {
  return http.delete<void>(PORT1 + `/posts/${id}`);
};

//通知公告列表（管理端）
export const getNoticeList = (params: Notice.QueryNotice) => {
  return http.get<ResPage<Notice.NoticeItem>>(PORT1 + `/notices`, params);
};
//新增公告
export const addNotice = (data: Notice.CreateNotice) => {
  return http.post<void>(PORT1 + `/notices`, data);
};
//编辑公告
export const editNotice = (data: Notice.UpdateNotice) => {
  return http.put<void>(PORT1 + `/notices/${data.id}`, data);
};
//删除公告
export const delNotice = (id: number | string) => {
  return http.delete<void>(PORT1 + `/notices/${id}`);
};
//切换公告状态
export const changeNoticeStatus = (id: number | string, status: number) => {
  return http.put<void>(PORT1 + `/notices/${id}/status`, { status });
};
//切换公告置顶
export const changeNoticeTop = (id: number | string, isTop: boolean) => {
  return http.put<void>(PORT1 + `/notices/${id}/top`, { isTop });
};
//用户端已发布公告列表
export const getPublicNotices = (params: Notice.PublicQueryNotice) => {
  return http.get<ResPage<Notice.NoticeItem>>(PORT1 + `/notices/public`, params);
};
//用户端已发布公告详情
export const getPublicNoticeDetail = (id: number | string) => {
  return http.get<Notice.NoticeItem>(PORT1 + `/notices/public/${id}`);
};

//系统参数列表
export const getConfigList = (params: Config.QueryConfig) => {
  return http.get<ResPage<Config.ConfigItem>>(PORT1 + `/configs`, params);
};
//新增配置
export const addConfig = (data: Config.CreateConfig) => {
  return http.post<void>(PORT1 + `/configs`, data);
};
//编辑配置
export const editConfig = (data: Config.UpdateConfig) => {
  return http.put<void>(PORT1 + `/configs/${data.id}`, data);
};
//删除配置
export const delConfig = (id: number | string) => {
  return http.delete<void>(PORT1 + `/configs/${id}`);
};

//字典类型列表
export const getDictTypeList = (params: DictType.QueryDictType) => {
  return http.get<ResPage<DictType.DictTypeItem>>(PORT1 + `/dict-types`, params);
};
//新增字典类型
export const addDictType = (data: DictType.CreateDictType) => {
  return http.post<void>(PORT1 + `/dict-types`, data);
};
//编辑字典类型
export const editDictType = (data: DictType.UpdateDictType) => {
  return http.put<void>(PORT1 + `/dict-types/${data.id}`, data);
};
//删除字典类型
export const delDictType = (id: number | string) => {
  return http.delete<void>(PORT1 + `/dict-types/${id}`);
};

//字典数据列表（按字典类型）
export const getDictDataList = (params: DictData.QueryDictData) => {
  return http.get<ResPage<DictData.DictDataItem>>(PORT1 + `/dict-data`, params);
};
//新增字典数据
export const addDictData = (data: DictData.CreateDictData) => {
  return http.post<void>(PORT1 + `/dict-data`, data);
};
//编辑字典数据
export const editDictData = (data: DictData.UpdateDictData) => {
  return http.put<void>(PORT1 + `/dict-data/${data.id}`, data);
};
//删除字典数据
export const delDictData = (id: number | string) => {
  return http.delete<void>(PORT1 + `/dict-data/${id}`);
};
//按类型读取启用状态的字典数据
export const getDictDataByType = (dictType: string) => {
  return http.get<DictData.DictDataItem[]>(PORT1 + `/dict-data/type/${dictType}`);
};

//定时任务列表
export const getTaskList = (params: Task.QueryTask) => {
  return http.get<ResPage<Task.CronTask>>(PORT1 + `/tasks`, params);
};
//切换任务启停
export const toggleTask = (id: number | string, status: number) => {
  return http.put<void>(PORT1 + `/tasks/${id}/status`, { status });
};
//任务执行日志
export const getTaskLogs = (taskKey: string, params: Task.QueryTaskLog) => {
  return http.get<ResPage<Task.TaskLog>>(PORT1 + `/tasks/${taskKey}/logs`, params);
};
//清空任务执行日志
export const clearTaskLogs = (taskKey: string) => {
  return http.delete<void>(PORT1 + `/tasks/${taskKey}/logs`);
};

//文件列表
export const getFileList = (params: Upload.QueryFile) => {
  return http.get<ResPage<Upload.FileItem>>(PORT1 + `/files`, params);
};
//删除文件
export const delFile = (id: number | string) => {
  return http.delete<void>(PORT1 + `/files/${id}`);
};

//服务器状态
export const getServerInfo = () => {
  return http.get<Monitor.ServerInfo>(PORT1 + `/monitor/server`);
};
//应用信息
export const getAppInfo = () => {
  return http.get<Monitor.AppInfo>(PORT1 + `/monitor/app`);
};

//在线用户列表
export const getOnlineUserList = (params: Online.QueryOnlineUser) => {
  return http.get<ResPage<Online.OnlineUserItem>>(PORT1 + `/monitor/online`, params);
};
//强制下线
export const forceLogoutOnlineUser = (userId: number | string) => {
  return http.delete<void>(PORT1 + `/monitor/online/${userId}`);
};

//导出用户列表
export const exportUsers = (params?: object) =>
  http.download(PORT1 + `/users/export`, params ?? {});
//下载用户导入模板
export const getUserImportTemplate = () => http.download(PORT1 + `/users/import-template`);
//批量导入用户
export const importUsers = (formData: FormData) =>
  http.post<{ success: number }>(PORT1 + `/users/import`, formData);
//导出角色列表
export const exportRoles = (params?: object) =>
  http.download(PORT1 + `/roles/export`, params ?? {});
//导出登录日志
export const exportLoginLogs = (params?: object) =>
  http.download(PORT1 + `/logs/login/export`, params ?? {});
//导出操作日志
export const exportOperationLogs = (params?: object) =>
  http.download(PORT1 + `/logs/operation/export`, params ?? {});
//导出公告列表
export const exportNotices = (params?: object) =>
  http.download(PORT1 + `/notices/export`, params ?? {});
//导出文件记录
export const exportFiles = (params?: object) =>
  http.download(PORT1 + `/files/export`, params ?? {});

//缓存监控概览
export const getCacheInfo = () => http.get<Cache.CacheInfo>(PORT1 + `/monitor/cache`);
//缓存 key 列表
export const getCacheKeys = (params: Cache.QueryCacheKeys) =>
  http.get<ResPage<Cache.CacheKeyItem>>(PORT1 + `/monitor/cache/keys`, params);
//删除缓存 key
export const deleteCacheKey = (key: string) =>
  http.delete<{ deleted: number }>(PORT1 + `/monitor/cache/${encodeURIComponent(key)}`);

//新增按钮权限
export const createAuth = (data: {
  name: string;
  permission: string;
  menuId: number;
  type?: string;
  description?: string;
  sort?: number;
}) => http.post<void>(PORT1 + `/permissions`, data);
//更新按钮权限
export const updateAuth = (
  id: number | string,
  data: Partial<{
    name: string;
    permission: string;
    menuId: number;
    type?: string;
    description?: string;
    sort?: number;
  }>,
) => http.put<void>(PORT1 + `/permissions/${id}`, data);
//删除按钮权限
export const deleteAuth = (id: number | string) => http.delete<void>(PORT1 + `/permissions/${id}`);

//仪表盘统计聚合
export const getDashboardStats = () => http.get<Dashboard.Stats>(PORT1 + `/dashboard/stats`);

//创建定时任务
export const createTask = (data: {
  taskKey: string;
  taskName: string;
  cron: string;
  actionType: string;
  config?: Record<string, unknown>;
  description?: string;
}) => http.post<void>(PORT1 + `/tasks`, data);
//编辑定时任务
export const updateTask = (
  id: number | string,
  data: Partial<{
    taskName: string;
    cron: string;
    actionType: string;
    config?: Record<string, unknown>;
    description?: string;
  }>,
) => http.put<void>(PORT1 + `/tasks/${id}`, data);
//删除定时任务(含执行日志)
export const deleteTask = (taskKey: string) => http.delete<void>(PORT1 + `/tasks/${taskKey}`);

//标记公告已读(当前用户,幂等)
export const markNoticeRead = (id: number | string) =>
  http.post<void>(PORT1 + `/notices/${id}/read`);
//获取公告未读数(当前用户)
export const getNoticeUnreadCount = () =>
  http.get<{ unreadCount: number }>(PORT1 + `/notices/unread-count`);
