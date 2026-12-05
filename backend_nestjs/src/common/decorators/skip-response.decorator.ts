import { SetMetadata } from '@nestjs/common';

export const SKIP_RESPONSE_KEY = 'skip_response';

/**
 * 标记路由跳过统一 JSON 响应包装
 *
 * 用于文件流导出等接口:Handler 用 @Res() 直写响应,拦截器检测到本标记后放行。
 */
export const SkipResponse = () => SetMetadata(SKIP_RESPONSE_KEY, true);
