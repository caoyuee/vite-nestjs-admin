/**
 * @file auth.controller.ts
 * @description 认证控制器 - 处理登录、登出等认证相关的 HTTP 请求
 *
 * Controller 概念说明：
 * - Controller（控制器）负责处理 HTTP 请求
 * - 类似于 Vue Router 的路由处理函数
 * - 使用装饰器定义路由（@Get, @Post, @Put, @Delete）
 *
 * 类比前端：
 * - 类似于 Vue Router 的路由配置
 * - 类似于 Axios 拦截器中的请求处理
 * - @Controller('api/system/user') 类似于路由前缀
 *
 * 装饰器说明：
 * - @Controller(): 定义控制器和路由前缀
 * - @Post(): 定义 POST 请求处理方法
 * - @Body(): 获取请求体数据
 * - @UseGuards(): 使用守卫（权限验证）
 */

import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  UseGuards,
  UseInterceptors,
  ClassSerializerInterceptor,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { CaptchaService } from './captcha.service';
import { SystemConfigService } from '../config/config.service';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import {
  parseBrowser,
  parseOs,
  normalizeIp,
} from '../../utils/request-meta.util';
import type { JwtPayload } from '../../common/interfaces/response.interface';

/**
 * 认证控制器
 *
 * @class SystemAuthController
 * @description 处理认证相关请求，按统一接口契约暴露 `/api/system/auth` 接口。
 */
@ApiTags('认证')
@Controller('api/system/auth')
@UseInterceptors(ClassSerializerInterceptor)
export class SystemAuthController {
  /**
   * 构造函数
   *
   * @param authService - 认证业务服务
   */
  constructor(
    private readonly authService: AuthService,
    private readonly captchaService: CaptchaService,
    private readonly systemConfigService: SystemConfigService,
  ) {}

  /**
   * 获取登录验证码
   */
  @Public()
  @Get('captcha')
  @ApiOperation({ summary: '获取登录验证码' })
  async getCaptcha() {
    // 验证码开关/类型走系统参数(默认开/字母)
    const enabled = await this.readBooleanConfig(
      'system.login.captchaEnabled',
      true,
    );
    if (!enabled) {
      return {
        code: 200,
        message: 'success',
        data: { enabled: false, captchaId: '', svg: '' },
      };
    }
    const type = await this.readCaptchaType();
    const result = await this.captchaService.generateCaptcha(type);
    return { ...result, enabled: true };
  }

  /** 读布尔系统参数(缺省/非法回退默认值) */
  private async readBooleanConfig(
    key: string,
    defaultValue: boolean,
  ): Promise<boolean> {
    const value = await this.systemConfigService.getValue(key);
    return value === true ? true : value === false ? false : defaultValue;
  }

  /** 读验证码类型系统参数 */
  private async readCaptchaType(): Promise<'letter' | 'number'> {
    const value = await this.systemConfigService.getValue(
      'system.login.captchaType',
    );
    return value === 'number' ? 'number' : 'letter';
  }

  /**
   * 用户登录
   */
  @Public()
  @Post('login')
  @ApiOperation({ summary: '用户登录' })
  async login(@Body() loginDto: LoginDto, @Req() req: Request) {
    const userAgent = req.headers['user-agent'];
    return this.authService.login(loginDto, {
      ip: normalizeIp(req.ip),
      browser: parseBrowser(userAgent),
      os: parseOs(userAgent),
    });
  }

  /**
   * 用户退出登录
   */
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @ApiOperation({ summary: '退出登录' })
  @ApiBearerAuth()
  async logout(@CurrentUser() user: JwtPayload) {
    return this.authService.logout(user.sub);
  }
}
