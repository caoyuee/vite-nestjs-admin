/**
 * @file sanitize-html.util.ts
 * @description 富文本 HTML 清洗工具
 *
 * 用于公告等富文本内容保存前清洗，拦截 <script>、事件属性(onerror 等)、
 * javascript: 链接等 XSS 载荷。允许 wangEditor 常规排版标签。
 */
import sanitizeHtml from 'sanitize-html';

/** 允许的标签白名单（覆盖 wangEditor 常用排版） */
const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'sub',
  'sup',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'span',
  'div',
  'hr',
  'video',
];

const ALLOWED_ATTRS = {
  a: ['href', 'title', 'target', 'rel'],
  img: ['src', 'alt', 'title', 'width', 'height'],
  video: ['src', 'controls', 'width', 'height'],
  '*': ['style', 'class', 'id'],
};

/** 默认清洗配置 */
const DEFAULT_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: ALLOWED_ATTRS,
  allowedStyles: {
    '*': {
      'text-align': [/^left$/, /^right$/, /^center$/, /^justify$/],
      color: [/^#[0-9a-fA-F]{3,8}$/, /^rgb\(/],
      'background-color': [/^#[0-9a-fA-F]{3,8}$/, /^rgb\(/],
      'font-size': [/^[0-9.]+(px|em|rem|%)$/],
      'font-weight': [/^[0-9]+$/, /^bold$/, /^normal$/],
      width: [/^[0-9.]+(px|%|em|rem)$/],
      height: [/^[0-9.]+(px|%|em|rem)$/],
      margin: [/^[0-9.]+(px|em|rem|%)$/],
      'margin-left': [/^[0-9.]+(px|em|rem|%)$/],
      'margin-right': [/^[0-9.]+(px|em|rem|%)$/],
      'margin-top': [/^[0-9.]+(px|em|rem|%)$/],
      'margin-bottom': [/^[0-9.]+(px|em|rem|%)$/],
      padding: [/^[0-9.]+(px|em|rem|%)$/],
      'padding-left': [/^[0-9.]+(px|em|rem|%)$/],
      'padding-right': [/^[0-9.]+(px|em|rem|%)$/],
      'padding-top': [/^[0-9.]+(px|em|rem|%)$/],
      'padding-bottom': [/^[0-9.]+(px|em|rem|%)$/],
    },
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: {
    img: ['http', 'https'],
    a: ['http', 'https', 'mailto', 'tel'],
  },
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
  },
  allowVulnerableTags: false,
};

/**
 * 清洗富文本 HTML
 *
 * @param html - 原始 HTML
 * @returns 清洗后的安全 HTML（空输入返回空字符串）
 */
export function sanitizeRichText(html: string): string {
  if (!html) return '';
  return sanitizeHtml(html, DEFAULT_OPTIONS);
}
