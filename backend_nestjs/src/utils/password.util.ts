/**
 * @file password.util.ts
 * @description 密码复杂度校验工具
 *
 * 规则(与若依弱口令策略对齐):
 * - 长度 ≥ 6 位
 * - 必须同时包含字母和数字(拦纯数字/纯字母)
 */

/** 校验结果 */
export interface PasswordValidation {
  valid: boolean;
  /** 不通过时的错误提示 */
  message?: string;
}

/**
 * 校验密码复杂度
 *
 * @param password 待校验的明文密码
 * @returns 校验结果(不通过时携带错误提示)
 */
export function validatePasswordComplexity(
  password: string,
): PasswordValidation {
  if (!password || password.length < 6) {
    return { valid: false, message: '密码长度至少 6 位' };
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return { valid: false, message: '密码必须同时包含字母和数字' };
  }
  return { valid: true };
}
