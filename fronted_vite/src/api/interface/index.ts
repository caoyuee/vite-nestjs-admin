import type { UploadUserFile } from "element-plus";

// 请求响应参数（不包含data）
export interface Result {
  code: number;
  message: string;
}

// 请求响应参数（包含data）
export interface ResultData<T = unknown> extends Result {
  data: T;
}

// 分页响应参数
export interface ResPage<T> {
  list: T[];
  pageNum?: number;
  pageSize?: number;
  total: number;
}

// 分页请求参数
export interface ReqPage {
  pageNum: number;
  pageSize: number;
}

// 文件上传模块
export namespace Upload {
  export interface ResFileUrl {
    fileUrl: string;
  }

  // 文件管理列表项（对应后端 uploadFile 表）
  export interface FileItem {
    id: number;
    md5: string;
    originalName: string;
    filename: string;
    path: string;
    mimeType?: string | null;
    size: number;
    category: string;
    uploaderId?: number | null;
    uploaderName?: string | null;
    createTime: Date | string;
    updateTime?: Date | null;
    deleteTime?: Date | null;
  }

  // 文件管理列表查询参数（对应后端 FileListQueryDto）
  export interface QueryFile extends ReqPage {
    category?: string;
    originalName?: string;
    uploaderName?: string;
    startTime?: string; // 开始日期 (yyyy-MM-dd)
    endTime?: string; // 结束日期 (yyyy-MM-dd)
    [key: string]: unknown;
  }
}

// 登录模块
export namespace Login {
  export interface ReqLoginForm {
    username: string;
    password: string;
    captchaId: string;
    captchaCode: string;
  }
  export interface ResLogin {
    token: string;
  }
  export interface ResCaptcha {
    captchaId: string;
    svg: string;
  }
  export interface ResAuthButtons {
    /** 菜单 ID 列表 */
    useMenus: number[] | string[];
    /** 按钮权限标识符(扁平) */
    authButton: string[];
    /** 按菜单 routeName 分组的按钮权限(v-auth 使用) */
    authButtonList: { [routeName: string]: string[] };
    /** 表格列权限标识符 */
    useProTable: string[];
  }
  export interface UserInfo {
    username: string;
    name: string;
    email: string;
    phone: string;
    avatar: string;
    status: boolean;
    roles?: number[];
  }
}

// 用户管理模块
export namespace User {
  export interface ReqUserParams extends ReqPage {
    username: string;
    gender: number;
    idCard: string;
    email: string;
    address: string;
    createTime: string[];
    status: number;
  }
  export interface ResUserList {
    id: string;
    username: string;
    gender: number;
    user: { detail: { age: number } };
    idCard: string;
    email: string;
    address: string;
    createTime: string;
    status: number;
    avatar: string;
    photo: UploadUserFile[];
    children?: ResUserList[];
  }
  export interface ResStatus {
    userLabel: string;
    userValue: number;
  }
  export interface ResGender {
    genderLabel: string;
    genderValue: number;
  }
  export interface ResDepartment {
    id: string;
    name: string;
    children?: ResDepartment[];
  }
  export interface ResRole {
    id: string;
    name: string;
    children?: ResDepartment[];
  }
}

// 菜单管理模块
export namespace Menu {
  export interface Meta {
    icon: string | undefined;
    title: string;
    isLink: string | undefined;
    isHide: boolean;
    isFull: boolean;
    isAffix: boolean;
    isKeepAlive: boolean;
    activeMenu: string | undefined;
  }
  export interface BaseMenu {
    index: number; //菜单排序
    parentId: number | string; //父级ID
    type: number; //菜单类型 0分组 1页面
    path: string; //路由路径
    name: string; //路由名称
    component?: string; //组件路径
    redirect?: string; //路由重定向
    status: boolean; //状态
    meta: Meta; //meta 信息
  }

  export interface QueryMenuList extends ReqPage {
    path?: string; //路由路径
    name?: string; //路由名称
    component?: string; //组件路径
    status?: boolean;
    [key: string]: unknown;
  }

  export interface CreateMenu extends BaseMenu {
    meta: Meta; //meta 信息
  }

  export interface UpdateMenu extends Partial<BaseMenu> {
    id: string; //菜单ID
  }

  export interface MenuTreeItem extends BaseMenu {
    id: string;
    children?: MenuTreeItem[];
    createTime?: Date | string;
    updateTime?: Date | null | string;
  }
}
// 用户管理模块
export namespace SystemUser {
  /**
   * 用户相关类型配置
   *
   * @export
   * @interface UserItem
   * @typedef {UserItem}
   */
  export interface BaseUser {
    username: string;
    password?: string;
    name: string;
    departmentId: number;
    postId?: number;       // 岗位ID（可选，单岗位）
    email: string;
    phone: string;
    avatar: string;
    status: boolean;
    roles?: string[];
  }

  export interface QueryUser extends ReqPage {
    username?: string;
    name?: string;
    email?: string;
    phone?: string;
    status?: boolean;
    departmentId?: number;
    [key: string]: unknown;
  }
  export interface CreateUser extends BaseUser {
    password: string;
  }

  export interface UpdateUser extends Partial<BaseUser> {
    id: string;
  }

  /**
   * 个人中心资料更新参数
   *
   * 只能修改姓名/邮箱/电话/头像，不允许改登录账号、角色、状态、部门。
   */
  export interface UpdateProfile {
    name?: string;
    email?: string;
    phone?: string;
    avatar?: string;
  }

  export interface UserItem extends BaseUser {
    id: string;
    departmentName?: string;
    postName?: string;     // 岗位名称（列表冗余展示）
    createTime: Date | string;
    updateTime: Date | null | string;
  }

  export interface UserLogin {
    username: string;
    password: string;
    [key: string]: unknown;
  }
}

//角色管理模块
export namespace Role {
  /**
   * 角色相关类型配置
   *
   * @export
   * @interface RequestRoleList
   * @typedef {RequestRoleList}
   * @extends {Page}
   */

  export interface BaseRole {
    role: string;
    name: string;
    sort: number;
    description?: string;
    status: boolean;
    useProTable: string[];
    authButton: string[];
    useMenus: string[];
    /** 数据范围:1全部 2自定义部门 3本部门 4本部门及以下 5仅本人 */
    dataScope?: number;
    /** 自定义部门 ID 列表(dataScope=2 时生效) */
    customDept?: number[];
  }

  export interface QueryRole extends ReqPage {
    role?: string;
    name?: string;
    status?: boolean;
    [key: string]: unknown;
  }

  export interface CreateRole extends BaseRole {
    description: string;
  }

  export interface UpdateRole extends Partial<BaseRole> {
    id: string;
  }

  export interface RoleItem extends BaseRole {
    id: string;
    createTime: Date | string;
    updateTime: Date | null | string;
  }

  export interface AuthData {
    id: string;
    useProTable?: string[];
    authButton?: string[];
    useMenus?: string[];
  }
  export interface ResetPassword {
    oldPassword: string;
    newPassword: string;
  }
}

//部门管理模块
export namespace Department {
  export interface BaseDepartment {
    parentId: number;
    name: string;
    code: string;
    sort: number;
    leader?: string | null;
    phone?: string | null;
    email?: string | null;
    status: boolean;
    remark?: string | null;
  }

  export interface QueryDepartment extends ReqPage {
    name?: string;
    code?: string;
    status?: boolean;
    [key: string]: unknown;
  }

  export interface CreateDepartment extends BaseDepartment { }

  export interface UpdateDepartment extends Partial<BaseDepartment> {
    id: number;
  }

  export interface DepartmentItem extends BaseDepartment {
    id: number;
    createTime: Date | string;
    updateTime: Date | null | string;
    children?: DepartmentItem[];
  }
}

//岗位管理模块
export namespace Post {
  export interface BasePost {
    name: string;       // 岗位名称
    code: string;       // 岗位编码
    sort: number;       // 排序
    status: boolean;    // 状态
    remark?: string;    // 备注
  }

  export interface QueryPost extends ReqPage {
    name?: string;
    code?: string;
    status?: boolean;
    [key: string]: unknown;
  }

  export interface CreatePost extends BasePost { }

  export interface UpdatePost extends Partial<BasePost> {
    id: number;
  }

  export interface PostItem extends BasePost {
    id: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}

//通知公告模块
export namespace Notice {
  export interface BaseNotice {
    title: string;        // 标题
    content: string;      // 富文本内容
    type: string;         // 类型：notice=公告 info=通知
    isTop: boolean;       // 是否置顶
    status: number;       // 状态：0=草稿 1=已发布 2=已下线
  }

  export interface QueryNotice extends ReqPage {
    title?: string;
    type?: string;
    status?: number;
    [key: string]: unknown;
  }

  export interface PublicQueryNotice extends ReqPage { }

  export interface CreateNotice extends BaseNotice { }

  export interface UpdateNotice extends Partial<BaseNotice> {
    id: number;
  }

  export interface NoticeItem extends BaseNotice {
    id: number;
    publisherName: string;
    publisherId?: number | null;
    publishTime?: Date | string | null;
    viewCount: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}

//系统参数配置模块
export namespace Config {
  export interface BaseConfig {
    name: string;          // 配置名称
    configKey: string;     // 配置键
    configValue: string;   // 配置值
    configType: string;    // 类型：string/number/boolean/json
    isBuiltin: boolean;    // 是否内置
    status: number;        // 状态：0=禁用 1=启用
    remark?: string;       // 备注
  }

  export interface QueryConfig extends ReqPage {
    name?: string;
    configKey?: string;
    configType?: string;
    status?: number;
    [key: string]: unknown;
  }

  export interface CreateConfig extends BaseConfig { }

  export interface UpdateConfig extends Partial<BaseConfig> {
    id: number;
  }

  export interface ConfigItem extends BaseConfig {
    id: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}

//定时任务模块
export namespace Task {
  export interface CronTask {
    id: number;
    taskKey: string;      // 任务键
    taskName: string;     // 任务名称
    cron: string;         // Cron 表达式
    status: number;       // 状态：0=停用 1=启用
    description?: string; // 描述
    createTime?: Date | string;
    updateTime?: Date | null | string;
  }

  export interface TaskLog {
    id: number;
    taskKey: string;
    taskName: string;
    startTime: Date | string;
    endTime: Date | string;
    duration: number;
    status: number;       // 0=失败 1=成功
    message?: string;
    createTime?: Date | string;
  }

  export interface QueryTask extends ReqPage {
    taskName?: string;
    taskKey?: string;
    status?: number;
    [key: string]: unknown;
  }

  export interface QueryTaskLog extends ReqPage {
    taskKey?: string;
    status?: number;
    [key: string]: unknown;
  }
}

//系统监控模块
export namespace Monitor {
  export interface ServerInfo {
    cpu: { usage: number };                       // CPU 使用率(%)
    memory: { total: number; used: number; usage: number }; // 内存：总/已用(GB)、使用率(%)
    disk: { total: number; used: number; usage: number };   // 磁盘：总/已用(GB)、使用率(%)
    loadAvg: number[];                            // 系统负载(1/5/15分钟)
    platform: string;                             // 操作系统
    arch: string;                                 // 系统架构
    hostname: string;                             // 主机名
    uptime: number;                               // 运行时长(秒)
  }

  export interface AppInfo {
    name: string;          // 应用名称
    version: string;       // 应用版本
    nodeVersion: string;   // Node 版本
    env: string;           // 运行环境
    port: string;          // 服务端口
    dbType: string;        // 数据库类型
    dbVersion: string;     // 数据库版本
    startTime: string;     // 启动时间
    runtime: number;       // 运行时长(秒)
    runtimeText: string;   // 运行时长(可读)
  }
}

//字典类型模块
export namespace DictType {
  export interface BaseDictType {
    name: string;        // 类型名称
    dictType: string;    // 类型编码
    status: number;      // 状态：0=禁用 1=启用
    remark?: string;     // 备注
  }

  export interface QueryDictType extends ReqPage {
    name?: string;
    dictType?: string;
    status?: number;
    [key: string]: unknown;
  }

  export interface CreateDictType extends BaseDictType { }

  export interface UpdateDictType extends Partial<BaseDictType> {
    id: number;
  }

  export interface DictTypeItem extends BaseDictType {
    id: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}

//字典数据模块
export namespace DictData {
  export interface BaseDictData {
    dictType: string;    // 所属字典类型编码
    label: string;       // 显示文本
    value: string;       // 实际值
    tag: string;         // 标签类型
    sort: number;        // 排序
    status: number;      // 状态：0=禁用 1=启用
  }

  export interface QueryDictData extends ReqPage {
    dictType: string;    // 必填
    label?: string;
    value?: string;
    status?: number;
    [key: string]: unknown;
  }

  export interface CreateDictData extends BaseDictData { }

  export interface UpdateDictData extends Partial<BaseDictData> {
    id: number;
  }

  export interface DictDataItem extends BaseDictData {
    id: number;
    createTime: Date | string;
    updateTime: Date | null | string;
  }
}

export namespace Auth {
  export interface AuthDataList {
    id: string;
    sort: number;
    name: string;
    permission: string;
    type: string;
    description: string;
    menuId?: number;
    createTime: Date;
    updateTime: Date | null;
    deleteTime: Date | null;
  }
}

// 系统日志模块
export namespace System {
  /**
   * 日志查询参数
   */
  export interface LogParams {
    time?: string;        // 日志时间基准（ISO格式日期字符串）
    pageNumber?: number;  // 页码（默认1）
    pageSize?: number;    // 每页数量（默认10）
    level?: string;       // 日志级别（error, http, info）
    keyword?: string;    // 关键字搜索
    startTime?: string;   // 开始时间（yyyy-MM-dd格式）
    endTime?: string;     // 结束时间（yyyy-MM-dd格式）
  }

  /**
   * 清空日志参数
   */
  export interface ClearLogsParams {
    startTime?: string;  // 开始时间（yyyy-MM-dd格式），不传则清除所有
    endTime?: string;    // 结束时间（yyyy-MM-dd格式），不传则清除所有
    level?: string;      // 日志级别，不传则清除所有级别
    keyword?: string;    // 关键字，不传则不限制
  }

  /**
   * 日志条目
   */
  export interface LogItem {
    timestamp: string;    // 时间戳
    level: string;        // 日志级别
    message: string;      // 消息内容
    method?: string;      // 请求方法
    url?: string;         // 请求URL
    status?: number;      // 状态码
    duration?: number;    // 请求耗时
    ip?: string;          // IP地址
    user?: string;       // 用户
    error?: string;       // 错误信息
  }

  /**
   * 日志响应
   */
  export interface LogResponse {
    list: LogItem[];      // 日志列表
    total: number;       // 总数
    pageNumber: number;  // 当前页码
  }

  /**
   * 登录日志查询参数
   */
  export interface LoginLogParams {
    pageNumber?: number;  // 页码
    pageSize?: number;    // 每页数量
    username?: string;    // 用户名
    status?: boolean;     // 登录结果：true=成功 false=失败
    startTime?: string;   // 开始时间（yyyy-MM-dd）
    endTime?: string;     // 结束时间（yyyy-MM-dd）
  }

  /**
   * 登录日志条目
   */
  export interface LoginLogItem {
    id: number;
    username: string;      // 登录用户名
    ip: string;            // 登录 IP
    location?: string | null; // 归属地（预留）
    browser?: string | null;  // 浏览器
    os?: string | null;       // 操作系统
    status: boolean;          // 登录结果
    message?: string | null;  // 结果描述
    createTime: Date | string; // 登录时间
  }

  /**
   * 操作日志查询参数
   */
  export interface OperationLogParams {
    pageNumber?: number;  // 页码
    pageSize?: number;    // 每页数量
    module?: string;      // 操作模块
    username?: string;    // 用户名
    status?: boolean;     // 操作结果：true=成功 false=失败
    startTime?: string;   // 开始时间（yyyy-MM-dd）
    endTime?: string;     // 结束时间（yyyy-MM-dd）
  }

  /**
   * 操作日志条目
   */
  export interface OperationLogItem {
    id: number;
    userId?: number | null;    // 操作人 ID
    username?: string | null;  // 操作人用户名
    module: string;            // 操作模块（如：用户管理）
    method: string;            // 请求方法
    url: string;               // 请求路径
    params?: unknown;          // 请求参数（已脱敏）
    status: boolean;           // 操作结果
    message?: string | null;   // 结果描述
    duration?: number | null;  // 耗时（ms）
    ip?: string | null;        // 操作 IP
    createTime: Date | string; // 操作时间
  }
}

//在线用户模块
export namespace Online {
  /** 在线用户列表项 */
  export interface OnlineUserItem {
    userId: number;
    username: string;
    name: string;
    ip: string;
    browser: string;
    os: string;
    loginTime: string;
    ttl: number;
  }

  export interface QueryOnlineUser extends ReqPage {
    username?: string;
    [key: string]: unknown;
  }
}

//缓存监控模块
export namespace Cache {
  /** 缓存概览 */
  export interface CacheInfo {
    redisVersion: string;
    connectedClients: number;
    usedMemory: string;
    usedMemoryPeak: string;
    maxMemory: string;
    dbSize: number;
    keyspaceHits: number;
    keyspaceMisses: number;
    hitRate: number;
    prefixes: { prefix: string; count: number }[];
  }

  /** 缓存 key 列表项 */
  export interface CacheKeyItem {
    key: string;
    type: string;
    ttl: number;
    value: string;
  }

  export interface QueryCacheKeys {
    prefix: string;
    pageNum?: number;
    pageSize?: number;
    [key: string]: unknown;
  }
}
