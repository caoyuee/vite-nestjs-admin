/**
 * @file data-scope.constants.ts
 * @description 数据权限(数据范围)常量与类型定义
 *
 * 与若依(RuoYi)对齐的 5 档数据范围:
 * 1=全部数据 2=自定义部门 3=本部门 4=本部门及以下 5=仅本人
 */

/** 数据范围取值 */
export const DATA_SCOPE = {
  /** 全部数据 */
  ALL: 1,
  /** 自定义部门(按角色 customDept 配置) */
  CUSTOM: 2,
  /** 本部门 */
  DEPT: 3,
  /** 本部门及以下(含全部子孙部门) */
  DEPT_AND_CHILD: 4,
  /** 仅本人 */
  SELF: 5,
} as const;

export type DataScopeValue = (typeof DATA_SCOPE)[keyof typeof DATA_SCOPE];

/**
 * 数据范围解析结果
 *
 * - all:不做过滤
 * - filter:可见数据 = deptIds 部门内的数据;selfOnly 为 true 时再并入本人(userId)的数据
 */
export type DataScopeResult =
  | { kind: 'all' }
  | { kind: 'filter'; deptIds: number[]; selfOnly: boolean; userId: number };

/** 数据范围展示名(前端下拉/列表 tag 使用) */
export const DATA_SCOPE_LABELS: Record<number, string> = {
  [DATA_SCOPE.ALL]: '全部数据',
  [DATA_SCOPE.CUSTOM]: '自定义部门',
  [DATA_SCOPE.DEPT]: '本部门',
  [DATA_SCOPE.DEPT_AND_CHILD]: '本部门及以下',
  [DATA_SCOPE.SELF]: '仅本人',
};
