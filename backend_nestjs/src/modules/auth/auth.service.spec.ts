import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { CaptchaService } from './captcha.service';
import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';
import type Redis from 'ioredis';
import { SystemConfigService } from '../config/config.service';

describe('AuthService captcha login', () => {
  const createService = (
    options: {
      failCount?: number;
      maxFailCount?: number | null;
      failTtl?: number;
      captchaEnabled?: boolean;
    } = {},
  ) => {
    const prisma = {
      user: {
        findFirst: jest.fn(),
      },
    } satisfies Pick<PrismaService, 'user'>;
    const jwtService = {
      sign: jest.fn(() => 'token-value'),
    } satisfies Pick<JwtService, 'sign'>;
    const tokenStore = {
      saveSession: jest.fn().mockResolvedValue(undefined),
      removeSession: jest.fn().mockResolvedValue(undefined),
      isTokenValid: jest.fn().mockResolvedValue(true),
      getFailCount: jest.fn().mockResolvedValue(options.failCount ?? 0),
      getFailTtl: jest.fn().mockResolvedValue(options.failTtl ?? -2),
      recordFail: jest.fn().mockResolvedValue(undefined),
      clearFail: jest.fn().mockResolvedValue(undefined),
    };
    const configService = {
      getValue: jest
        .fn()
        .mockImplementation((key: string) =>
          Promise.resolve(
            key === 'system.login.maxFailCount' &&
              options.maxFailCount !== undefined
              ? options.maxFailCount
              : key === 'system.login.captchaEnabled' &&
                  options.captchaEnabled !== undefined
                ? options.captchaEnabled
                : null,
          ),
        ),
    };
    // 内存存储 mock:set/get/del 真实读写,支持"验证码一次性消费"语义
    const captchaStore = new Map<string, string>();
    const captchaRedis = {
      set: jest.fn((key: string, val: string) => {
        captchaStore.set(key, val);
        return Promise.resolve('OK');
      }),
      get: jest.fn((key: string) =>
        Promise.resolve(captchaStore.get(key) ?? null),
      ),
      del: jest.fn((key: string) => {
        captchaStore.delete(key);
        return Promise.resolve(1);
      }),
    };
    const captchaService = new CaptchaService(
      captchaRedis as unknown as Redis,
      () => 'A7K9',
    );
    const logService = {
      recordLoginLog: jest.fn(),
    };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      tokenStore as unknown as TokenStoreService,
      captchaService,
      logService as never,
      configService as unknown as SystemConfigService,
    );

    return {
      service,
      prisma,
      jwtService,
      tokenStore,
      captchaService,
      logService,
      configService,
    };
  };

  it('rejects login before querying user when captcha is invalid', async () => {
    const { service, prisma } = createService();

    await expect(
      service.login({
        username: 'admin',
        password: '123456',
        captchaId: 'missing',
        captchaCode: 'wrong',
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('logs in with a valid captcha and invalidates the captcha after use', async () => {
    const { service, prisma, jwtService, tokenStore, captchaService } =
      createService();
    const captcha = await captchaService.generateCaptcha();
    prisma.user.findFirst.mockResolvedValue({
      id: 1,
      username: 'admin',
      name: '管理员',
      password: bcrypt.hashSync('123456', 10),
      roles: '1',
    });

    const result = await service.login({
      username: 'admin',
      password: '123456',
      captchaId: captcha.captchaId,
      captchaCode: 'a7k9',
    });

    expect(result.data.token).toBe('token-value');
    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: '1',
      username: 'admin',
      roles: ['1'],
    });
    expect(tokenStore.saveSession).toHaveBeenCalledWith(
      1,
      'token-value',
      expect.objectContaining({ username: 'admin', name: '管理员' }),
    );
    await expect(
      service.login({
        username: 'admin',
        password: '123456',
        captchaId: captcha.captchaId,
        captchaCode: 'a7k9',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  describe('登录锁定', () => {
    const captchaOf = async (
      captchaService: CaptchaService,
    ): Promise<{ captchaId: string; captchaCode: string }> => {
      const captcha = await captchaService.generateCaptcha();
      return { captchaId: captcha.captchaId, captchaCode: 'a7k9' };
    };

    it('失败计数达上限时拒绝登录(默认阈值 5)', async () => {
      const { service, prisma, tokenStore, captchaService } = createService({
        failCount: 5,
        failTtl: 300,
        captchaEnabled: false,
      });
      prisma.user.findFirst.mockResolvedValue({
        id: 1,
        username: 'admin',
        name: '管理员',
        password: bcrypt.hashSync('123456', 10),
        roles: '1',
      });
      // 每次登录重新生成验证码参数(验证码一次性消费)
      const loginPayload = async () => ({
        username: 'admin',
        password: '123456',
        ...(await captchaOf(captchaService)),
      });

      // 提示携带真实剩余时间:failTtl 300s → 5 分钟
      await expect(service.login(await loginPayload())).rejects.toThrow(
        /账号已锁定/,
      );
      await expect(service.login(await loginPayload())).rejects.toThrow(
        /请 5 分钟后再试/,
      );
      expect(tokenStore.getFailCount).toHaveBeenCalledWith('admin');
      expect(tokenStore.getFailTtl).toHaveBeenCalledWith('admin');
    });

    it('失败计数达自定义上限(系统参数)时拒绝登录', async () => {
      const { service, prisma, captchaService } = createService({
        failCount: 2,
        maxFailCount: 2,
        captchaEnabled: false,
      });
      prisma.user.findFirst.mockResolvedValue({
        id: 1,
        username: 'admin',
        name: '管理员',
        password: bcrypt.hashSync('123456', 10),
        roles: '1',
      });
      const login = {
        username: 'admin',
        password: '123456',
        ...(await captchaOf(captchaService)),
      };

      await expect(service.login(login)).rejects.toThrow(/账号已锁定/);
    });

    it('密码错误时记录失败计数', async () => {
      const { service, prisma, tokenStore, captchaService } = createService({
        captchaEnabled: false,
      });
      prisma.user.findFirst.mockResolvedValue({
        id: 1,
        username: 'admin',
        name: '管理员',
        password: bcrypt.hashSync('123456', 10),
        roles: '1',
      });
      const login = {
        username: 'admin',
        password: 'wrong-password',
        ...(await captchaOf(captchaService)),
      };

      await expect(service.login(login)).rejects.toThrow('密码错误');
      expect(tokenStore.recordFail).toHaveBeenCalledWith('admin', 10);
    });

    it('登录成功后清除失败计数', async () => {
      const { service, prisma, tokenStore, captchaService } = createService({
        failCount: 2,
        captchaEnabled: false,
      });
      prisma.user.findFirst.mockResolvedValue({
        id: 1,
        username: 'admin',
        name: '管理员',
        password: bcrypt.hashSync('123456', 10),
        roles: '1',
      });
      const login = {
        username: 'admin',
        password: '123456',
        ...(await captchaOf(captchaService)),
      };

      await service.login(login);

      expect(tokenStore.clearFail).toHaveBeenCalledWith('admin');
    });

    it('未达上限时正常登录', async () => {
      const { service, prisma, captchaService } = createService({
        failCount: 3,
        maxFailCount: 5,
        captchaEnabled: false,
      });
      prisma.user.findFirst.mockResolvedValue({
        id: 1,
        username: 'admin',
        name: '管理员',
        password: bcrypt.hashSync('123456', 10),
        roles: '1',
      });
      const login = {
        username: 'admin',
        password: '123456',
        ...(await captchaOf(captchaService)),
      };

      const result = await service.login(login);
      expect(result.data.token).toBe('token-value');
    });
  });
});
