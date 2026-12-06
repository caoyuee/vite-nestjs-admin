import { validatePasswordComplexity } from './password.util';

describe('validatePasswordComplexity', () => {
  it('纯数字不通过', () => {
    expect(validatePasswordComplexity('123456').valid).toBe(false);
    expect(validatePasswordComplexity('123456').message).toContain(
      '字母和数字',
    );
  });

  it('纯字母不通过', () => {
    expect(validatePasswordComplexity('abcdef').valid).toBe(false);
  });

  it('长度不足 6 位不通过', () => {
    expect(validatePasswordComplexity('ab12').valid).toBe(false);
    expect(validatePasswordComplexity('ab12').message).toContain('至少 6 位');
  });

  it('空密码不通过', () => {
    expect(validatePasswordComplexity('').valid).toBe(false);
  });

  it('字母加数字组合通过', () => {
    expect(validatePasswordComplexity('abc123').valid).toBe(true);
    expect(validatePasswordComplexity('Abc@1234').valid).toBe(true);
    expect(validatePasswordComplexity('admin123').valid).toBe(true);
  });
});
