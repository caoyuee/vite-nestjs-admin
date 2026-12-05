# 缓存监控设计

- 日期:2026-12-05
- 状态:已确认
- 范围:Redis 概览信息 + 已知前缀 key 列表 + 白名单删除 + 前端缓存监控页面

## 背景与目标

对齐若依的"缓存监控/缓存列表"能力:查看 Redis 运行信息与业务缓存 key,支持清理指定 key。当前 Redis 中唯一的业务前缀是会话相关 `token_`/`token_info_`(验证码为内存 store 不占 Redis);白名单定义为常量集合,后续新增缓存前缀(如登录锁定)时同步扩展。

## 需求决策(已与用户确认)

| 决策点 | 结论 |
| --- | --- |
| 接口归属 | monitor 模块,`/api/system/monitor/cache` |
| key 删除 | 白名单校验:仅允许已知业务前缀,防误删;带 @OperationLog 审计 |
| 遍历方式 | SCAN(不用 KEYS 防阻塞) |
| 前端 | 独立页面 cacheMonitor:Redis 信息卡片 + 前缀分组 + key 列表弹窗 |

## 接口契约(均需登录)

| 接口 | 说明 |
| --- | --- |
| `GET /api/system/monitor/cache` | 概览:`redis.info()` 解析(版本/连接客户端数/内存 used/峰值/最大上限/key 总数 dbsize/命中率 hits/(hits+misses))+ 白名单前缀的 key 计数 |
| `GET /api/system/monitor/cache/keys?prefix&pageNum&pageSize` | 指定前缀 key 列表:key 名/类型/TTL/值预览(string 取值、hash 取全字段 JSON 截断 200 字符);按 key 名排序内存分页;prefix 必须在白名单内否则 400 |
| `DELETE /api/system/monitor/cache/:key` | 删除 key:key 必须命中白名单前缀,否则 400;成功返回 `{ deleted: 0|1 }` |

白名单常量:`CACHE_KEY_PREFIXES = ['token_', 'token_info_']`,放 `common/constants/cache.constants.ts`。

## 实现

- `monitor.service` 注入 `@Inject(REDIS_CLIENT) redis`(全局模块提供);新增 `getCacheInfo`/`getCacheKeys`/`deleteCacheKey`,SCAN 计数与列表复用私有 `scanKeys(pattern)`
- 前端:`views/system/cacheMonitor/index.vue`(信息卡片沿用 monitor 页 metric-card 风格;前缀表格"查看 keys"打开弹窗,弹窗内表格含删除按钮,删除带 ElMessageBox 确认);api 函数 `getCacheInfo`/`getCacheKeys`/`deleteCacheKey`
- 菜单人工添加(component `/system/cacheMonitor/index`)

## 测试方案

- monitor.service.spec(monitor mock 补 redis):概览解析命中率/前缀计数、keys 列表分页与非白名单 400、删除白名单校验
- 全量 check/build/test;人工联调:真实 Redis 下页面展示与删除
