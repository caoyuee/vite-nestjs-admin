# 在线用户+强退实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复认证链路 Redis 比对(登出/强退立即生效),记录登录会话信息,提供在线用户列表与强制下线接口及前端页面。

**Architecture:** 全局 RedisModule 统一提供 REDIS_CLIENT;新建 TokenStoreService 作为 token/会话信息读写层;JwtAuthGuard 认证后比对 Redis(fail-closed);monitor 模块新增 GET /online 与 DELETE /online/:userId;前端 ProTable 页面。

**Tech Stack:** NestJS 11 + ioredis(SCAN/HASH)、Jest、Vue 3 + Element Plus + ProTable。

**设计文档:** `docs/superpowers/specs/2026-12-05-online-user-design.md`

**执行环境约定:** 同数据权限计划(pnpm、命令目录、每任务提交)。

---

### Task 1: 全局 RedisModule + TokenStoreService(TDD)

**Files:**
- Create: `backend_nestjs/src/common/redis.module.ts`
- Create: `backend_nestjs/src/common/services/token-store.service.spec.ts`
- Create: `backend_nestjs/src/common/services/token-store.service.ts`
- Modify: `backend_nestjs/src/app.module.ts`、`backend_nestjs/src/modules/auth/auth.module.ts`

- [ ] **Step 1: 写失败测试 `token-store.service.spec.ts`**

```ts
import { Redis } from 'ioredis';
import { TokenStoreService } from './token-store.service';

/** 链式 multi mock(ioredis multi 返回支持链式调用并以 exec 收尾) */
const createMulti = () => {
  const multi: Record<string, jest.Mock> = {
    set: jest.fn(),
    del: jest.fn(),
    hset: jest.fn(),
    expire: jest.fn(),
    exec: jest.fn().mockResolvedValue([]),
  };
  return multi;
};

const createRedis = () => ({
  multi: jest.fn(),
  del: jest.fn(),
  get: jest.fn(),
  hgetall: jest.fn(),
  ttl: jest.fn(),
  scan: jest.fn(),
});

describe('TokenStoreService', () => {
  let redis: ReturnType<typeof createRedis>;
  let service: TokenStoreService;

  beforeEach(() => {
    redis = createRedis();
    service = new TokenStoreService(redis as unknown as Redis);
  });

  it('saveSession 同步写入 token 与会话信息,TTL 一致', async () => {
    const multi = createMulti();
    redis.multi.mockReturnValue(multi);

    await service.saveSession(9, 'jwt-abc', {
      username: 'tom',
      name: '汤姆',
      ip: '127.0.0.1',
      browser: 'Chrome',
      os: 'Windows',
      loginTime: '2026-12-05T10:00:00.000Z',
    });

    expect(redis.multi).toHaveBeenCalled();
    expect(multi.set).toHaveBeenCalledWith('token_9', 'jwt-abc', 'EX', 7 * 24 * 60 * 60);
    expect(multi.del).toHaveBeenCalledWith('token_info_9');
    expect(multi.hset).toHaveBeenCalledWith(
      'token_info_9',
      expect.objectContaining({ username: 'tom', name: '汤姆' }),
    );
    expect(multi.expire).toHaveBeenCalledWith('token_info_9', 7 * 24 * 60 * 60);
    expect(multi.exec).toHaveBeenCalled();
  });

  it('removeSession 同时删除 token 与会话信息', async () => {
    redis.del.mockResolvedValue(2);
    await service.removeSession('9');
    expect(redis.del).toHaveBeenCalledWith('token_9', 'token_info_9');
  });

  it('isTokenValid 比对存储 token', async () => {
    redis.get.mockResolvedValue('jwt-abc');
    await expect(service.isTokenValid('9', 'jwt-abc')).resolves.toBe(true);
    await expect(service.isTokenValid('9', 'jwt-other')).resolves.toBe(false);
  });

  it('listSessions 遍历 SCAN 并解析会话', async () => {
    redis.scan
      .mockResolvedValueOnce(['5', ['token_info_9', 'token_info_10']])
      .mockResolvedValueOnce(['0', []]);
    redis.hgetall
      .mockResolvedValueOnce({
        username: 'tom',
        name: '汤姆',
        ip: '127.0.0.1',
        browser: 'Chrome',
        os: 'Windows',
        loginTime: '2026-12-05T10:00:00.000Z',
      })
      .mockResolvedValueOnce({});
    redis.ttl.mockResolvedValue(3600);

    const sessions = await service.listSessions();

    expect(redis.scan).toHaveBeenCalledWith('0', 'MATCH', 'token_info_*', 'COUNT', 100);
    expect(sessions).toEqual([
      {
        userId: 9,
        username: 'tom',
        name: '汤姆',
        ip: '127.0.0.1',
        browser: 'Chrome',
        os: 'Windows',
        loginTime: '2026-12-05T10:00:00.000Z',
        ttl: 3600,
      },
    ]);
  });
});
```

- [ ] **Step 2: 运行确认失败**

```bash
cd backend_nestjs && pnpm test token-store
```

Expected: FAIL(Cannot find module './token-store.service')。

- [ ] **Step 3: 实现 `token-store.service.ts`**

```ts
/**
 * @file token-store.service.ts
 * @description 登录会话存储服务 - token 与在线会话信息的统一读写层
 *
 * Key 设计(单端登录,每用户一个会话):
 * - token_{userId}       String  JWT token,用于主动失效比对
 * - token_info_{userId}  Hash    会话信息(username/name/ip/browser/os/loginTime)
 * 两个 key TTL 同步(7 天),登录时覆盖写入,登出/强退时一并删除。
 */

import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../../config/redis.config';

/** 会话 TTL(秒):与 JWT 有效期一致 */
export const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

/** 登录会话信息(存于 Redis Hash) */
export interface SessionInfo {
  username: string;
  name: string;
  ip: string;
  browser: string;
  os: string;
  loginTime: string;
}

/** 在线会话列表项 */
export interface OnlineSession {
  userId: number;
  username: string;
  name: string;
  ip: string;
  browser: string;
  os: string;
  loginTime: string;
  /** 剩余有效秒数 */
  ttl: number;
}

@Injectable()
export class TokenStoreService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private tokenKey(userId: number | string): string {
    return `token_${userId}`;
  }

  private infoKey(userId: number | string): string {
    return `token_info_${userId}`;
  }

  /**
   * 登录成功后保存 token 与会话信息(覆盖旧会话,单端登录语义)
   */
  async saveSession(userId: number | string, token: string, info: SessionInfo): Promise<void> {
    const multi = this.redis.multi();
    multi.set(this.tokenKey(userId), token, 'EX', TOKEN_TTL_SECONDS);
    // hset 不会清空旧字段,先删再写保证结构干净
    multi.del(this.infoKey(userId));
    multi.hset(this.infoKey(userId), { ...info });
    multi.expire(this.infoKey(userId), TOKEN_TTL_SECONDS);
    await multi.exec();
  }

  /**
   * 删除会话(登出/强退共用)
   */
  async removeSession(userId: number | string): Promise<void> {
    await this.redis.del(this.tokenKey(userId), this.infoKey(userId));
  }

  /**
   * 校验请求 token 是否为当前有效会话 token
   */
  async isTokenValid(userId: string, token: string): Promise<boolean> {
    const stored = await this.redis.get(this.tokenKey(userId));
    return stored === token;
  }

  /**
   * 遍历在线会话(SCAN token_info_*,避免 KEYS 阻塞)
   */
  async listSessions(): Promise<OnlineSession[]> {
    const sessions: OnlineSession[] = [];
    let cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(cursor, 'MATCH', 'token_info_*', 'COUNT', 100);
      cursor = next;
      for (const key of keys) {
        const userId = Number(key.replace('token_info_', ''));
        if (!Number.isInteger(userId)) continue;
        const info = await this.redis.hgetall(key);
        if (!info || Object.keys(info).length === 0) continue;
        const ttl = await this.redis.ttl(key);
        sessions.push({
          userId,
          username: info.username ?? '',
          name: info.name ?? '',
          ip: info.ip ?? '',
          browser: info.browser ?? 'Unknown',
          os: info.os ?? 'Unknown',
          loginTime: info.loginTime ?? '',
          ttl,
        });
      }
    } while (cursor !== '0');
    return sessions;
  }
}
```

- [ ] **Step 4: 新建全局 `redis.module.ts` 并注册**

```ts
/**
 * @file redis.module.ts
 * @description 全局 Redis 模块 - 统一提供 REDIS_CLIENT 供任意模块注入
 */
import { Global, Module } from '@nestjs/common';
import { REDIS_CLIENT, createRedisClient } from '../config/redis.config';

@Global()
@Module({
  providers: [{ provide: REDIS_CLIENT, useFactory: createRedisClient }],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
```

`app.module.ts`:import `RedisModule`,在 imports 数组 `PrismaModule` 前后加入 `RedisModule`。

`auth.module.ts`:providers 与 exports 中删除 `{ provide: REDIS_CLIENT, useFactory: createRedisClient }` 与 `REDIS_CLIENT` 导出项(全局模块提供);`createRedisClient` 的 import 若不再使用一并移除。

- [ ] **Step 5: 运行测试 + 类型检查**

```bash
cd backend_nestjs && pnpm test token-store && pnpm check
```

Expected: PASS;auth.service.spec 若因 REDIS_CLIENT 解析失败,属 Task 3 改造范围——本步先确认除 auth.service.spec 外无编译错误(auth.service 仍注入 Redis,可正常解析全局 provider,不受影响)。

- [ ] **Step 6: 提交**

```bash
git add backend_nestjs/src/common backend_nestjs/src/app.module.ts backend_nestjs/src/modules/auth/auth.module.ts
git commit -m "feat(nestjs): 全局 Redis 模块与会话存储服务"
```

---

### Task 2: JwtAuthGuard 认证后比对 Redis

**Files:**
- Modify: `backend_nestjs/src/common/guards/jwt-auth.guard.ts`

- [ ] **Step 1: 修改守卫**

import 区新增:

```ts
import type { Request } from 'express';
import { TokenStoreService } from '../services/token-store.service';
```

构造函数与 canActivate 改为:

```ts
  constructor(
    private reflector: Reflector,
    private readonly tokenStore: TokenStoreService,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // Passport 验证签名与过期时间
    await super.canActivate(context);

    // 主动失效比对:请求 token 必须与 Redis 存储一致(登出/强退后立即失效)
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user as { sub?: string } | undefined;
    const authorization = request.headers.authorization;
    if (!user?.sub || !authorization) {
      throw new UnauthorizedException('未授权，请先登录');
    }
    const token = authorization.replace(/^Bearer\s+/i, '');
    try {
      const valid = await this.tokenStore.isTokenValid(user.sub, token);
      if (!valid) {
        throw new UnauthorizedException('登录已失效，请重新登录');
      }
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      // Redis 故障 fail-closed:拒绝请求,安全优先
      throw new UnauthorizedException('登录状态校验失败，请重新登录');
    }
    return true;
  }
```

`handleRequest` 保持不变。

- [ ] **Step 2: 验证并提交**

```bash
cd backend_nestjs && pnpm check && pnpm test
git add backend_nestjs/src/common/guards/jwt-auth.guard.ts
git commit -m "fix(nestjs): JWT 守卫比对 Redis 实现主动失效"
```

Expected: check 通过;既有测试全 PASS(单测不实例化守卫)。

---

### Task 3: AuthService 接入 TokenStoreService(TDD)

**Files:**
- Modify: `backend_nestjs/src/modules/auth/auth.service.ts`、`auth.service.spec.ts`

- [ ] **Step 1: 看 auth.service.spec.ts 现有 redis mock 并适配**

现有用例以 redis mock(set/del/get)构造 AuthService。改造:mock 改为 `tokenStore`(`saveSession/removeSession/isTokenValid` jest.fn),构造参数替换;涉及登出/validateToken 的断言改为对应方法断言;登录成功用例断言 `tokenStore.saveSession` 被调用且参数含会话信息。

- [ ] **Step 2: 修改 auth.service.ts**

- import 区新增 `import { TokenStoreService } from '../../common/services/token-store.service';`;`@Inject(REDIS_CLIENT) redis` 注入替换为 `private readonly tokenStore: TokenStoreService`(移除 `Inject` 与 `Redis`/`REDIS_CLIENT` import)
- `login` 步骤 4 替换为:

```ts
    // 步骤 4:保存 token 与会话信息(单端登录,覆盖旧会话)
    await this.tokenStore.saveSession(user.id, token, {
      username: user.username,
      name: user.name,
      ip: meta?.ip || '未知',
      browser: meta?.browser || 'Unknown',
      os: meta?.os || 'Unknown',
      loginTime: new Date().toISOString(),
    });
```

- `logout` 主体替换为 `await this.tokenStore.removeSession(userId);`
- `validateToken` 主体替换为 `return this.tokenStore.isTokenValid(userId, token);`

- [ ] **Step 3: 运行测试 + 类型检查**

```bash
cd backend_nestjs && pnpm test auth && pnpm check
```

Expected: PASS。

- [ ] **Step 4: 提交**

```bash
git add backend_nestjs/src/modules/auth
git commit -m "refactor(nestjs): 认证服务接入会话存储并记录会话信息"
```

---

### Task 4: monitor 在线用户接口(TDD)

**Files:**
- Modify: `backend_nestjs/src/modules/monitor/monitor.service.ts`、`monitor.service.spec.ts`、`monitor.controller.ts`、`monitor.module.ts`
- Create: `backend_nestjs/src/modules/monitor/dto/online-user-query.dto.ts`

- [ ] **Step 1: 写失败测试(monitor.service.spec.ts 追加)**

按既有 mock 风格,构造 `new MonitorService(prisma, tokenStore)`(tokenStore mock:`listSessions`/`removeSession`):

```ts
  it('在线用户列表按 username 过滤并倒序分页', async () => {
    tokenStore.listSessions.mockResolvedValue([
      { userId: 1, username: 'admin', name: '管理员', ip: '1.1.1.1', browser: 'Chrome', os: 'Windows', loginTime: '2026-12-05T09:00:00.000Z', ttl: 100 },
      { userId: 2, username: 'tom', name: '汤姆', ip: '2.2.2.2', browser: 'Firefox', os: 'macOS', loginTime: '2026-12-05T10:00:00.000Z', ttl: 200 },
      { userId: 3, username: 'tommy', name: '汤米', ip: '3.3.3.3', browser: 'Edge', os: 'Linux', loginTime: '2026-12-05T08:00:00.000Z', ttl: 300 },
    ]);

    const result = await service.getOnlineUserList({ pageNum: 1, pageSize: 10, username: 'tom' });

    expect(result.data.total).toBe(2);
    expect(result.data.list.map((u: { username: string }) => u.username)).toEqual(['tom', 'tommy']);
  });

  it('强退删除目标用户会话', async () => {
    await service.forceLogout('9');
    expect(tokenStore.removeSession).toHaveBeenCalledWith('9');
  });
```

- [ ] **Step 2: 运行确认失败**

```bash
cd backend_nestjs && pnpm test monitor
```

- [ ] **Step 3: 实现**

`dto/online-user-query.dto.ts`:

```ts
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/** 在线用户列表查询参数 */
export class OnlineUserQueryDto {
  @ApiPropertyOptional({ description: '页码', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNum?: number;

  @ApiPropertyOptional({ description: '每页数量', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;

  @ApiPropertyOptional({ description: '用户名(模糊匹配)' })
  @IsOptional()
  @IsString()
  username?: string;
}
```

`monitor.service.ts`:构造注入 `tokenStore`(import TokenStoreService);新增两个方法:

```ts
  /**
   * 在线用户分页列表
   *
   * SCAN 汇总在线会话(量级=在线用户数),username 过滤后按登录时间倒序内存分页。
   */
  async getOnlineUserList(query: OnlineUserQueryDto) {
    const { pageNum = 1, pageSize = 10, username } = query;
    const all = await this.tokenStore.listSessions();
    const filtered = username
      ? all.filter((s) => s.username.includes(username))
      : all;
    filtered.sort((a, b) => b.loginTime.localeCompare(a.loginTime));
    const start = (pageNum - 1) * pageSize;
    const list = filtered.slice(start, start + pageSize);
    return {
      code: 200,
      message: 'success',
      data: { list, total: filtered.length, pageNum, pageSize },
    };
  }

  /**
   * 强制下线(删除会话 token 与信息,守卫比对后立即失效)
   */
  async forceLogout(userId: string) {
    await this.tokenStore.removeSession(userId);
    return { code: 200, message: '强退成功', data: null };
  }
```

`monitor.module.ts`:providers 不变(TokenStoreService 来自全局模块)。

`monitor.controller.ts`:import 补 `Delete, Param, Query`、`OperationLog`、`OnlineUserQueryDto`;新增:

```ts
  @Get('online')
  @ApiOperation({ summary: '在线用户列表' })
  getOnlineUserList(@Query() query: OnlineUserQueryDto) {
    return this.monitorService.getOnlineUserList(query);
  }

  @Delete('online/:userId')
  @OperationLog('在线用户')
  @ApiOperation({ summary: '强制下线' })
  forceLogout(@Param('userId') userId: string) {
    return this.monitorService.forceLogout(userId);
  }
```

- [ ] **Step 4: 验证并提交**

```bash
cd backend_nestjs && pnpm test monitor && pnpm check
git add backend_nestjs/src/modules/monitor
git commit -m "feat(nestjs): 在线用户列表与强制下线接口"
```

---

### Task 5: 前端在线用户页面

**Files:**
- Modify: `fronted_vite/src/api/interface/index.ts`、`fronted_vite/src/api/modules/system.ts`
- Create: `fronted_vite/src/views/system/onlineUser/index.vue`

- [ ] **Step 1: interface 加 Online 命名空间**(文件末尾追加)

```ts
//在线用户模块
export namespace Online {
  /** 在线用户列表项 */
  export interface OnlineUserItem {
    userId: number;
    username: string;
    name: string;
    ip: string;
    browser: string;
    os: string;
    loginTime: string;
    ttl: number;
  }

  export interface QueryOnlineUser extends ReqPage {
    username?: string;
    [key: string]: unknown;
  }
}
```

- [ ] **Step 2: api/modules/system.ts 加接口**(import type 行补 `Online`)

```ts
//在线用户列表
export const getOnlineUserList = (params: Online.QueryOnlineUser) => {
  return http.get<ResPage<Online.OnlineUserItem>>(PORT1 + `/monitor/online`, params);
};
//强制下线
export const forceLogoutOnlineUser = (userId: number | string) => {
  return http.delete<void>(PORT1 + `/monitor/online/${userId}`);
};
```

- [ ] **Step 3: 新建 `views/system/onlineUser/index.vue`**

```vue
<template>
  <div class="table-box">
    <ProTable ref="proTable" title="在线用户" :columns="columns" :requestApi="getOnlineUserList"
      :pagination="true" :initParam="initParam">
      <template #operation="scope">
        <el-button v-if="String(scope.row.userId) !== currentUserId" type="danger" link :icon="Delete"
          @click="handleForceLogout(scope.row)">强退</el-button>
      </template>
    </ProTable>
  </div>
</template>

<script setup lang="ts" name="onlineUser">
import { ref } from "vue";
import { Delete } from "@element-plus/icons-vue";
import ProTable from "@/components/ProTable/index.vue";
import { getOnlineUserList, forceLogoutOnlineUser } from "@/api/modules/system";
import { useHandleData } from "@/hooks/useHandleData";
import { useUserStore } from "@/stores/modules/user";
import type { Online } from "@/api/interface";
import type { ProTableInstance, ColumnProps } from "@/components/ProTable/interface";

const proTable = ref<ProTableInstance>();
const initParam = ref<Online.QueryOnlineUser>({});
const userStore = useUserStore();
// 当前登录用户:自己的行不展示强退按钮(强退自己等于登出,由登出入口承担)
const currentUserId = String(userStore.userInfo?.sub ?? "");

const columns: ColumnProps<Online.OnlineUserItem>[] = [
  { prop: "username", label: "用户名", search: { el: "input" } },
  { prop: "name", label: "姓名" },
  { prop: "ip", label: "登录 IP" },
  { prop: "browser", label: "浏览器" },
  { prop: "os", label: "操作系统" },
  { prop: "loginTime", label: "登录时间" }
];

const handleForceLogout = async (row: Online.OnlineUserItem) => {
  await useHandleData(forceLogoutOnlineUser, row.userId, `强制下线【${row.name || row.username}】`);
  proTable.value?.getTableList?.();
};
</script>
```

注意:实施时核对 `useUserStore` 的实际字段名与 `userStore.userInfo` 的类型(以 `stores/modules/user.ts` 为准,若不含 JWT sub,则从登录响应存储处取;该字段核对属于本步骤,发现不一致时按实际字段调整并同步 `README` 无需变更)。

- [ ] **Step 4: 前端检查**

```bash
cd fronted_vite && pnpm check
```

Expected: 退出码 0。

- [ ] **Step 5: 提交**

```bash
git add fronted_vite/src/api fronted_vite/src/views/system/onlineUser
git commit -m "feat(frontend): 在线用户页面与强退"
```

---

### Task 6: 全量验证与文档

- [ ] **Step 1: 后端 `pnpm check` / `pnpm build` / `pnpm test`,前端 `pnpm check` / `pnpm build`**
- [ ] **Step 2: README「已实现功能」补充一条在线用户说明**
- [ ] **Step 3: 菜单人工步骤说明(随提交信息/汇报给出):在「菜单管理」新增"在线用户"页面菜单,component 填 `/system/onlineUser/index`;或执行 SQL:**

```sql
-- 模板:parent_id 取"系统监控"目录的实际 ID(menu 表以 name='monitor' 目录为准,执行前先 SELECT id)
INSERT INTO menu (type, parent_id, path, name, name_zh, component, redirect, status, meta, index, create_time, update_time)
VALUES (2, <系统监控目录ID>, '/onlineUser', 'onlineUser', '在线用户', '/system/onlineUser/index', NULL, true,
        '{"icon": "Monitor", "isKeepAlive": true}', 1, NOW(), NOW());
```

(执行前先 `SELECT id, name, name_zh FROM menu WHERE type = 1;` 核对目录 ID 与 meta 结构,以现有记录为准调整。)

- [ ] **Step 4: 提交文档 `docs: 在线用户功能说明`**

**人工联调项(数据库可用后):** 双账号登录验证在线列表;强退后旧会话 401;登出后旧 token 401(修复验证);菜单添加后页面可访问。
