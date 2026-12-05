# 在线用户+强退设计

- 日期:2026-12-05
- 状态:已确认
- 范围:认证链路 Redis 比对修复 + 登录会话信息记录 + 在线用户列表/强退接口 + 前端在线用户页面

## 背景与目标

对齐若依的"在线用户"能力:查看当前在线用户并强制下线。

实施前核对发现一个真实缺陷:登录时 token 存入 Redis(`token_{userId}`)、登出时删除,但 `JwtStrategy`/`JwtAuthGuard` **均不比对 Redis**——登出后旧 token 在签名有效期内(7 天)仍然可用,"主动失效"并不成立。强退功能以此为前提,因此本设计包含认证链路修复。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 会话模式 | 单端登录:每用户一个 token,新登录覆盖旧会话,在线列表每用户一条 |
| 认证链路修复 | 一并修复:守卫认证成功后比对请求 token 与 Redis 存储,不一致/不存在即 401 |
| Redis 故障策略 | fail-closed:校验失败/Redis 异常均拒绝请求(登录本就依赖 Redis,安全优先) |
| UA 解析 | 复用既有 `src/utils/request-meta.util.ts` 的 parseBrowser/parseOs,不新增依赖 |
| 接口归属 | 挂既有 monitor 模块(`/api/system/monitor`),与若依"系统监控"域一致 |

## 数据结构(Redis)

| Key | 类型 | 内容 | TTL |
| --- | --- | --- | --- |
| `token_{userId}` | String | JWT(现状保留) | 7 天 |
| `token_info_{userId}` | Hash | username/name/ip/browser/os/loginTime(ISO) | 7 天,与 token 同步写入 |

登出与强退均删除两个 key;新登录覆盖旧会话(单端语义)。

## 基础设施调整

- 新建全局 `RedisModule`(`src/common/redis.module.ts`,@Global):唯一提供 `REDIS_CLIENT` 的位置;`AuthModule` 中的同名 provider/导出移除
- 新建 `TokenStoreService`(`src/common/services/token-store.service.ts`):token 与会话信息的统一读写层
  - `saveSession(userId, token, info)`:multi 写两个 key,TTL 同步
  - `removeSession(userId)`:登出/强退共用
  - `isTokenValid(userId, token)`:比对存储 token
  - `listSessions()`:`SCAN token_info_*`(不用 KEYS,防阻塞)逐个 hgetall + ttl
- `AuthService` 的 Redis 直操改走 `TokenStoreService`;既有 `validateToken` 方法保留并委托

## 认证链路修复(JwtAuthGuard)

- `canActivate`:`@Public()` 提前放行不变;`super.canActivate` 通过后,从 `Authorization` 提取 Bearer token,调 `isTokenValid(user.sub, token)`
- 不一致/不存在 → 401「登录已失效,请重新登录」;Redis 异常 → 401「登录状态校验失败」(fail-closed)
- 影响面:每个受保护请求多一次 Redis GET;守卫被各模块 `@UseGuards` 使用,依赖经全局模块注入,无需改各业务模块

## 接口契约(monitor 模块,`/api/system/monitor`)

| 路由 | 说明 |
| --- | --- |
| `GET /api/system/monitor/online` | 在线用户分页列表;Query: pageNum/pageSize/username;SCAN 汇总后按 loginTime 倒序内存分页 |
| `DELETE /api/system/monitor/online/:userId` | 强制下线:删除两个 key,带 `@OperationLog('在线用户')`,立即生效(下次请求 401) |

列表项:`{ userId, username, name, ip, browser, os, loginTime, ttl }`;符合统一 `{ code, message, data }` 与分页 `{ list, total, pageNum, pageSize }` 契约。

## 前端

- `api/interface/index.ts` 新增 `Online` 命名空间;`api/modules/system.ts` 新增 `getOnlineUserList`/`forceLogoutOnlineUser`
- 新页面 `views/system/onlineUser/index.vue`:ProTable(用户名/姓名/IP/浏览器/操作系统/登录时间/操作-强退,带确认框),支持用户名搜索;强退后刷新列表
- 菜单记录为数据库数据:不自动 seed,人工步骤——在「菜单管理」新增页面菜单(component 填 `/system/onlineUser/index`),或执行计划中提供的 SQL 模板

## 边界与已知限制

- 单端登录:同账号新登录会顶掉旧会话(被顶会话下次请求 401)
- 在线列表 SCAN 的量级 = 在线用户数,小数据量内存分页可接受
- 自己强退自己 = 登出,后端不特判,前端对自己的行不展示强退按钮
- 强退后前端复用现有 401 处理跳转登录页

## 测试方案

- `token-store.service.spec.ts`(mock ioredis):saveSession 双 key 同步 TTL、removeSession 删两 key、isTokenValid 比对、listSessions 过滤/解析
- `monitor.service.spec.ts` 补用例:列表筛选+倒序+分页、强退删 key
- 守卫行为以人工联调覆盖(登出/强退后旧 token 401);全量 check/build/test 前后端
- 人工联调项:双账号登录验证在线列表;强退后旧会话 401;登出后旧 token 401(修复验证)
