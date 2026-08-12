/**
 * @file request-meta.util.ts
 * @description 请求元信息解析工具（IP、浏览器、操作系统）
 *
 * 用于登录日志和操作日志记录，从 HTTP 请求中提取用户侧信息。
 * 不新增第三方依赖，仅基于 user-agent 字符串做常见关键字匹配。
 */

/**
 * 解析 User-Agent 中的浏览器信息
 *
 * 匹配顺序注意：Edge 需在 Chrome 之前判断（Edge UA 含 Chrome 关键字）。
 *
 * @param userAgent - 请求头 user-agent 字符串
 * @returns 浏览器名称，无法识别返回 '未知'
 */
export function parseBrowser(userAgent?: string): string {
  if (!userAgent) return '未知';
  if (userAgent.includes('Edg')) return 'Edge';
  if (userAgent.includes('Chrome')) return 'Chrome';
  if (userAgent.includes('Safari')) return 'Safari';
  if (userAgent.includes('Firefox')) return 'Firefox';
  if (userAgent.includes('Opera') || userAgent.includes('OPR')) return 'Opera';
  if (userAgent.includes('Trident') || userAgent.includes('MSIE')) return 'IE';
  return '未知';
}

/**
 * 解析 User-Agent 中的操作系统信息
 *
 * @param userAgent - 请求头 user-agent 字符串
 * @returns 操作系统名称，无法识别返回 '未知'
 */
export function parseOs(userAgent?: string): string {
  if (!userAgent) return '未知';
  if (userAgent.includes('Windows')) return 'Windows';
  if (userAgent.includes('Mac OS X') || userAgent.includes('Macintosh'))
    return 'macOS';
  if (userAgent.includes('iPhone') || userAgent.includes('iPad')) return 'iOS';
  if (userAgent.includes('Android')) return 'Android';
  if (userAgent.includes('Linux')) return 'Linux';
  return '未知';
}

/**
 * 规范化客户端 IP
 *
 * 处理 IPv6 映射地址（::ffff:127.0.0.1 → 127.0.0.1）并剔除端口。
 *
 * @param ip - 原始 IP（req.ip 或 socket.remoteAddress）
 * @returns 规范化的 IP 字符串
 */
export function normalizeIp(ip?: string): string {
  if (!ip) return '未知';
  let value = ip.replace(/^::ffff:/, '');
  const portIndex = value.lastIndexOf(':');
  // 仅当冒号后面是纯数字端口时截断（避免破坏 IPv6 地址）
  if (/^:\d+$/.test(value.slice(portIndex))) {
    value = value.slice(0, portIndex);
  }
  return value || '未知';
}
