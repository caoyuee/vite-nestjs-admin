/**
 * @file cache.constants.ts
 * @description 缓存监控常量 - 可监控/可清理的 Redis key 前缀白名单
 *
 * 仅白名单内的前缀允许查看与删除,防止误删其他系统的 key。
 * 新增业务缓存前缀时同步维护此列表。
 */

/** 允许监控与删除的 Redis key 前缀白名单 */
export const CACHE_KEY_PREFIXES = ['token_', 'token_info_'] as const;

/** 值预览最大长度(超出截断) */
export const CACHE_VALUE_PREVIEW_LENGTH = 200;
