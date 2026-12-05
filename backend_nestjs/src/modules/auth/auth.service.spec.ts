import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { CaptchaService } from './captcha.service';
import { PrismaService } from '../../common/services/prisma.service';
import { TokenStoreService } from '../../common/services/token-store.service';

describe('AuthService captcha login', () => {
  const createService = () => {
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
    };
    const captchaService = new CaptchaService(() => 'A7K9');
    const logService = {
      recordLoginLog: jest.fn(),
    };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      tokenStore as unknown as TokenStoreService,
      captchaService,
      logService as never,
    );

    return { service, prisma, jwtService, tokenStore, captchaService, logService };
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
    const captcha = captchaService.generateCaptcha();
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
});
