import { sanitizeRichText } from './sanitize-html.util';

describe('sanitizeRichText', () => {
  it('keeps safe formatting tags', () => {
    const result = sanitizeRichText('<p><strong>标题</strong>正文</p>');
    expect(result).toContain('<strong>');
    expect(result).toContain('正文');
  });

  it('strips script tags', () => {
    const result = sanitizeRichText('<p>你好</p><script>alert(1)</script>');
    expect(result).not.toContain('<script');
    expect(result).toContain('你好');
  });

  it('strips event handler attributes', () => {
    const result = sanitizeRichText('<img src="x" onerror="alert(1)">');
    expect(result).not.toContain('onerror');
  });

  it('blocks javascript: URLs', () => {
    const result = sanitizeRichText('<a href="javascript:alert(1)">点我</a>');
    expect(result).not.toContain('javascript:');
  });

  it('returns empty string for empty input', () => {
    expect(sanitizeRichText('')).toBe('');
  });

  it('strips dangerous CSS from style attribute', () => {
    const result = sanitizeRichText(
      '<div style="background-image:url(javascript:alert(1)); width:expression(alert(1))">x</div>',
    );
    expect(result).not.toContain('javascript:');
    expect(result).not.toContain('expression');
  });

  it('keeps safe inline styles', () => {
    const result = sanitizeRichText(
      '<p style="text-align:center;color:#ff0000">x</p>',
    );
    expect(result).toContain('text-align');
  });
});
