# 登录锁定 + Token 滑动续期设计

- 日期:2026-12-05
- 状态:已确认
- 范围:登录失败锁定(参数走系统参数表) + Token 滑动续期(JWT 过期权威移交 Redis)

## 背景与目标

对齐若依两项安全能力:密码连续错误 N 次锁定账号;token 滑动续期(活跃不过期,无操作自然过期)。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 锁定参数 | 系统参数表管理:`system.login.maxFailCount`(默认 5)、`system.login.lockMinutes`(默认 10),系统参数页面可即时调整 |
| 锁定触发 | 仅"密码错误"计数(用户不存在不计数);达上限 401「账号已锁定」;登录成功清计数 |
| JWT 过期 | `ignoreExpiration: true`,过期权威移交 Redis TTL(签名仍校验防伪造;Redis 比对仍拦截登出/强退/顶号;fail-closed 不变) |
| 续期策略 | 每次认证成功请求检查 `token_` 剩余 TTL,低于阈值(3 天=7 天一半)时把 `token_`/`token_info_` 续回满 7 天 |

## 实现

### 登录锁定(Redis key:`login_fail_{username}`,String 计数,EX=lockMinutes)

操作封装进 `TokenStoreService`:`getFailCount(username)` / `recordFail(username, lockMinutes)`(INCR+首次 EX)/ `clearFail(username)`。

`auth.service.login` 流程调整:验证码通过、查库后、密码验证前检查计数(达上限 401,提示剩余分钟=ttl/60);密码错误分支 `recordFail`(达上限提示已锁定);登录成功 `clearFail`。

`auth.module` imports 增加 `ConfigModule`;`AuthService` 注入 `SystemConfigService` 读参数(登录低频,两次 DB 读可接受)。

### Token 滑动续期

- `jwt.strategy`:`ignoreExpiration: false → true`
- `TokenStoreService.renewSessionTtlIfNeeded(userId)`:读取 `token_` TTL,`0 < ttl < RENEW_THRESHOLD_SECONDS(3 天)` 时 `expire` 两个 key 回满 7 天
- `JwtAuthGuard` 比对成功后调用(续期失败静默容忍,不影响本次请求;合法性校验仍 fail-closed)

## 测试方案

- `token-store.spec`:renew 低于阈值续期/高于阈值不动、failCount INCR/EX/clear
- `auth.service.spec`:达上限锁定 401、密码错误计数、成功清计数
- 全量 check/build/test;人工联调:连续错密码锁定、系统参数改阈值生效、活跃会话 TTL 回满
