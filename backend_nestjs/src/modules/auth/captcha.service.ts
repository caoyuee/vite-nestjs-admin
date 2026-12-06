import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { REDIS_CLIENT } from '../../config/redis.config';
import type Redis from 'ioredis';

export interface CaptchaResponse {
  /** 是否启用验证码(false 时前端隐藏输入框,登录跳过校验) */
  enabled: boolean;
  captchaId: string;
  svg: string;
}

type CaptchaCodeFactory = (type: CaptchaType) => string;

export type CaptchaType = 'letter' | 'number';

export const CAPTCHA_CODE_FACTORY = 'CAPTCHA_CODE_FACTORY';
const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const NUMBER_CHARS = '23456789';
/** 验证码 TTL(秒) */
const CAPTCHA_TTL_SECONDS = 5 * 60;
/** 验证码 Redis key 前缀 */
const CAPTCHA_KEY_PREFIX = 'captcha_';

/**
 * 验证码服务
 *
 * @description 生成 SVG 验证码,答案存 Redis(TTL 5 分钟)。
 * 支持系统参数开关(system.login.captchaEnabled,默认开)与类型切换
 * (system.login.captchaType:letter/number,默认 letter)。
 */
@Injectable()
export class CaptchaService {
  constructor(
    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,
    @Optional()
    @Inject(CAPTCHA_CODE_FACTORY)
    private readonly codeFactory?: CaptchaCodeFactory,
  ) {}

  /**
   * 生成 SVG 验证码
   *
   * @param captchaType 验证码类型(系统参数 system.login.captchaType 控制,默认 letter)
   * @returns 启用标记、验证码 ID 和 SVG 字符串
   */
  async generateCaptcha(
    captchaType: CaptchaType = 'letter',
  ): Promise<CaptchaResponse> {
    const captchaId = randomUUID();
    // 测试钩子优先;生产按类型生成
    const code = this.codeFactory
      ? this.codeFactory(captchaType)
      : createCode(captchaType);
    await this.redis.set(
      `${CAPTCHA_KEY_PREFIX}${captchaId}`,
      code.toLowerCase(),
      'EX',
      CAPTCHA_TTL_SECONDS,
    );

    return {
      enabled: true,
      captchaId,
      svg: createSvg(code),
    };
  }

  /**
   * 校验验证码
   *
   * @description 验证码无论成功或失败都会失效，避免重复提交。
   * @param captchaId - 验证码 ID
   * @param captchaCode - 用户输入的验证码
   * @returns 是否校验通过
   */
  async validateCaptcha(
    captchaId: string,
    captchaCode: string,
  ): Promise<boolean> {
    const key = `${CAPTCHA_KEY_PREFIX}${captchaId}`;

    const record = await this.redis.get(key);
    if (record === null) return false;

    await this.redis.del(key);
    return record === captchaCode.trim().toLowerCase();
  }

  /**
   * 断言验证码有效
   *
   * @throws UnauthorizedException 验证码错误或过期
   */
  async assertCaptcha(captchaId: string, captchaCode: string) {
    if (
      !captchaId ||
      !captchaCode ||
      !(await this.validateCaptcha(captchaId, captchaCode))
    ) {
      throw new UnauthorizedException('验证码错误或已过期');
    }
  }
}

/**
 * 创建随机验证码文本(letter=字母、number=数字)
 */
function createCode(type: CaptchaType): string {
  const chars = type === 'number' ? NUMBER_CHARS : CAPTCHA_CHARS;
  return Array.from({ length: 4 }, () =>
    chars.charAt(Math.floor(Math.random() * chars.length)),
  ).join('');
}

/**
 * 创建 SVG 图片字符串
 */
function createSvg(code: string) {
  const chars = code.split('');
  const text = chars
    .map((char, index) => {
      const x = 18 + index * 24;
      const y = 34 + Math.round(Math.random() * 8);
      const rotate = Math.round(Math.random() * 24 - 12);
      return `<text x="${x}" y="${y}" transform="rotate(${rotate} ${x} ${y})">${char}</text>`;
    })
    .join('');
  const lines = Array.from({ length: 4 }, () => {
    const x1 = Math.round(Math.random() * 120);
    const y1 = Math.round(Math.random() * 44);
    const x2 = Math.round(Math.random() * 120);
    const y2 = Math.round(Math.random() * 44);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="44" viewBox="0 0 120 44" role="img" aria-label="captcha">
  <rect width="120" height="44" rx="6" fill="#f5f7fa"/>
  <g stroke="#9ca3af" stroke-width="1" opacity="0.45">${lines}</g>
  <g fill="#1f2937" font-size="24" font-family="Arial, sans-serif" font-weight="700" letter-spacing="2">${text}</g>
</svg>`;
}
