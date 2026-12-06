import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from './prisma.service';
import { TokenStoreService } from './services/token-store.service';
import { JwtAuthGuard } from './jwt-auth.guard';

// mock passport 验证阶段(JwtAuthGuard.super.canActivate),变量名以 mock 开头供 jest 提升
const mockSuperCanActivate = jest.fn();
jest.mock('@nestjs/passport', () => ({
  AuthGuard: () =>
    class {
      canActivate() {
        return mockSuperCanActivate();
      }
    },
}));

/** 构造 ExecutionContext mock */
const createContext = (user?: unknown, authorization?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ user, headers: { authorization } }),
    }),
    getHandler: () => null,
    getClass: () => null,
  }) as unknown as ExecutionContext;

const createReflector = (isPublic?: boolean) =>
  ({
    getAllAndOverride: jest.fn().mockReturnValue(isPublic ?? false),
  }) as unknown as Reflector;

const createTokenStore = () => ({
  isTokenValid: jest.fn().mockResolvedValue(true),
  renewSessionTtlIfNeeded: jest.fn().mockResolvedValue(undefined),
});

const createPrisma = () => ({
  user: { findFirst: jest.fn() },
});

describe('JwtAuthGuard', () => {
  let tokenStore: ReturnType<typeof createTokenStore>;
  let prisma: ReturnType<typeof createPrisma>;
  let guard: JwtAuthGuard;

  beforeEach(() => {
    mockSuperCanActivate.mockReset();
    mockSuperCanActivate.mockResolvedValue(true);
    tokenStore = createTokenStore();
    prisma = createPrisma();
    guard = new JwtAuthGuard(
      createReflector(),
      tokenStore as unknown as TokenStoreService,
      prisma as unknown as PrismaService,
    );
  });

  it('标注 @Public 的接口直接放行,不查会话', async () => {
    guard = new JwtAuthGuard(
      createReflector(true),
      tokenStore as unknown as TokenStoreService,
      prisma as unknown as PrismaService,
    );
    await expect(guard.canActivate(createContext())).resolves.toBe(true);
    expect(mockSuperCanActivate).not.toHaveBeenCalled();
    expect(tokenStore.isTokenValid).not.toHaveBeenCalled();
  });

  it('请求无 token 时拒绝', async () => {
    await expect(
      guard.canActivate(createContext({ sub: '1' })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('token 与 Redis 会话不一致时拒绝(登出/强退后)', async () => {
    tokenStore.isTokenValid.mockResolvedValue(false);
    await expect(
      guard.canActivate(createContext({ sub: '1' }, 'Bearer bad-token')),
    ).rejects.toThrow('登录已失效');
  });

  it('用户已被禁用(status=false)时拒绝', async () => {
    prisma.user.findFirst.mockResolvedValue({ status: false });
    await expect(
      guard.canActivate(createContext({ sub: '5' }, 'Bearer good-token')),
    ).rejects.toThrow('账号已被禁用');
  });

  it('用户已被删除时拒绝', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(
      guard.canActivate(createContext({ sub: '5' }, 'Bearer good-token')),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('Redis 异常时 fail-closed 拒绝', async () => {
    prisma.user.findFirst.mockResolvedValue({ status: true });
    tokenStore.isTokenValid.mockRejectedValue(new Error('redis down'));
    await expect(
      guard.canActivate(createContext({ sub: '1' }, 'Bearer good-token')),
    ).rejects.toThrow('登录状态校验失败');
  });

  it('正常会话放行并触发滑动续期', async () => {
    prisma.user.findFirst.mockResolvedValue({ status: true });
    await expect(
      guard.canActivate(createContext({ sub: '5' }, 'Bearer good-token')),
    ).resolves.toBe(true);
    expect(tokenStore.renewSessionTtlIfNeeded).toHaveBeenCalledWith('5');
  });
});
