/**
 * @file api.e2e-spec.ts
 * @description 核心接口端到端测试(纯 HTTP) - 固化安全闭环/权限守卫/数据范围/Excel/锁定场景
 *
 * 前置条件:后端 dev 服务器运行中(pnpm start:dev,默认 http://localhost:3000),
 *          PostgreSQL/Redis 容器运行中。
 *
 * 环境变量:E2E_BASE_URL 可覆盖目标地址。
 * 幂等设计:每轮用唯一时间戳命名测试数据(role/user/lock key),软删残留互不冲突,
 *          afterAll 软删清理本轮数据;锁定计数 key 有 10 分钟 TTL 自动过期。
 */

import request from 'supertest';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const server = request(BASE);

/** 获取验证码参数(SVG text 元素中的字符即验证码) */
const getCaptcha = async () => {
  const res = await server.get('/api/system/auth/captcha').expect(200);
  const svg = res.body.data.svg as string;
  const captchaCode = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)]
    .map((m) => m[1])
    .join('');
  return { captchaId: res.body.data.captchaId as string, captchaCode };
};

/** 登录并返回响应 */
const login = async (username: string, password: string) => {
  const captcha = await getCaptcha();
  return server
    .post('/api/system/auth/login')
    .send({ username, password, ...captcha });
};

/** 登录并返回 token(失败抛错) */
const loginToken = async (username: string, password: string) => {
  const res = await login(username, password);
  // POST 登录的 HTTP 状态为 Nest 默认 201,业务码为 200
  expect(res.status).toBe(201);
  expect(res.body.code).toBe(200);
  return res.body.data.token as string;
};

describe('API e2e (核心场景固化)', () => {
  let adminToken: string;
  let limitedToken: string;
  let limitedUserId: number;
  let targetUserId: number;
  let limitedUsername: string;
  let lockUsername: string;

  beforeAll(async () => {
    // 每轮唯一时间戳命名,软删残留互不冲突
    const ts = Date.now();
    limitedUsername = `e2e_limited_user_${ts}`;
    lockUsername = `e2e_lock_${ts}`;
    const roleName = `e2e_limited_${ts}`;
    const targetUsername = `e2e_target_${ts}`;

    // admin 登录
    adminToken = await loginToken('admin', 'admin123');

    // 查询 system:user:edit 权限的 auth ID
    const perms = await server
      .get('/api/system/permissions?type=button&pageSize=200')
      .set('Authorization', `Bearer ${adminToken}`);
    const editAuth = perms.body.data.list.find(
      (p: { permission: string }) => p.permission === 'system:user:edit',
    );

    // 查询用户管理菜单 ID(菜单列表为树形,递归查找;菜单可见性校验依赖 useMenus)
    const menuRes = await server
      .get('/api/system/menus?pageSize=200')
      .set('Authorization', `Bearer ${adminToken}`);
    interface MenuNode {
      id: number | string;
      name: string;
      children?: MenuNode[];
    }
    const findMenuByName = (
      nodes: MenuNode[],
      target: string,
    ): MenuNode | undefined => {
      for (const n of nodes) {
        if (n.name === target) return n;
        const found = n.children
          ? findMenuByName(n.children, target)
          : undefined;
        if (found) return found;
      }
      return undefined;
    };
    const userManageMenu = findMenuByName(
      menuRes.body.data.list as MenuNode[],
      'userManage',
    );
    const userManageMenuId = userManageMenu?.id;

    // 创建受限角色:数据范围仅本人,仅用户编辑权限,可见菜单=用户管理
    await server
      .post('/api/system/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        role: roleName,
        name: 'E2E受限角色',
        description: 'e2e 专用',
        status: true,
        useMenus: userManageMenuId ? [Number(userManageMenuId)] : [],
        useProTable: [],
        authButton: [Number(editAuth.id)],
        dataScope: 5,
        customDept: [],
      });
    const roleRes = await server
      .get(`/api/system/roles?role=${roleName}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(roleRes.body.data.list).toHaveLength(1);
    const roleId = roleRes.body.data.list[0].id;

    // 创建受限用户与锁定测试用户
    for (const [username, password, name, roles] of [
      [limitedUsername, 'e2e_limited123', 'E2E受限用户', [roleId]],
      [lockUsername, 'e2e_lock123', 'E2E锁定用户', []],
    ] as [string, string, string, string[]][]) {
      await server
        .post('/api/system/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name,
          username,
          password,
          roles,
          status: true,
          departmentId: 1,
        });
    }

    // 登录受限用户并记录其用户 ID
    limitedToken = await loginToken(limitedUsername, 'e2e_limited123');
    const me = await server
      .get('/api/system/users/me')
      .set('Authorization', `Bearer ${limitedToken}`);
    limitedUserId = me.body.data.id;

    // 创建编辑目标用户
    await server
      .post('/api/system/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'E2E目标用户',
        username: targetUsername,
        password: 'e2e_target123',
        roles: [],
        status: true,
        departmentId: 1,
      });
    const targetRes = await server
      .get(`/api/system/users?username=${targetUsername}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(targetRes.body.data.list).toHaveLength(1);
    targetUserId = targetRes.body.data.list[0].id;
  });

  afterAll(async () => {
    // 软删清理本轮测试用户与角色
    const users = await server
      .get(
        `/api/system/users?username=${limitedUsername}&username=${lockUsername}&username=e2e_target_${Date.now()}`,
      )
      .set('Authorization', `Bearer ${adminToken}`);
    for (const u of users.body.data?.list ?? []) {
      await server
        .delete(`/api/system/users/${u.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
    void users;
  });

  describe('认证与验证码', () => {
    it('GET /captcha 返回验证码', async () => {
      const res = await server.get('/api/system/auth/captcha');
      expect(res.status).toBe(200);
      expect(res.body.data.captchaId).toBeDefined();
      expect(res.body.data.svg).toContain('<svg');
    });

    it('错误验证码登录被拒', async () => {
      const res = await server.post('/api/system/auth/login').send({
        username: 'admin',
        password: 'admin123',
        captchaId: 'not-exists',
        captchaCode: 'wrong',
      });
      expect(res.status).toBe(401);
    });

    it('admin 正确密码登录成功并返回 token', async () => {
      const res = await login('admin', 'admin123');
      // POST 登录的 HTTP 状态为 Nest 默认 201
      expect(res.status).toBe(201);
      expect(res.body.data.token).toBeDefined();
      // 单端登录:重新登录会顶掉旧会话,刷新 adminToken 供后续用例使用
      adminToken = res.body.data.token;
    });
  });

  describe('JWT 守卫与会话', () => {
    it('无 token 访问受保护接口返回 401', async () => {
      await server.get('/api/system/users?pageNum=1&pageSize=1').expect(401);
    });

    it('伪 token 访问受保护接口返回 401', async () => {
      await server
        .get('/api/system/users?pageNum=1&pageSize=1')
        .set('Authorization', 'Bearer not-a-real-token')
        .expect(401);
    });

    it('强退后旧 token 立即失效(401)', async () => {
      const token = await loginToken(limitedUsername, 'e2e_limited123');
      // admin 强退受限用户
      await server
        .delete(`/api/system/monitor/online/${limitedUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      // 旧 token 再访问 → 401
      await server
        .get('/api/system/users/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      // 重新登录恢复会话供后续用例使用
      limitedToken = await loginToken(limitedUsername, 'e2e_limited123');
    });
  });

  describe('按钮权限守卫', () => {
    it('拥有 system:user:edit 时编辑用户放行', async () => {
      const res = await server
        .put(`/api/system/users/${targetUserId}`)
        .set('Authorization', `Bearer ${limitedToken}`)
        .send({ id: String(targetUserId), name: 'E2E目标用户-改' });
      if (res.status !== 200) {
        // 失败时输出权限现场,便于定位
        const permRes = await server
          .get('/api/system/roles/current-permissions')
          .set('Authorization', `Bearer ${limitedToken}`);
        console.log('[诊断] 编辑响应:', res.status, res.body.message ?? '');
        console.log(
          '[诊断] current-permissions:',
          JSON.stringify(permRes.body.data),
        );
      }
      expect(res.status).toBe(200);
    });

    it('缺少 system:user:delete 时删除用户返回 403', async () => {
      const res = await server
        .delete(`/api/system/users/${targetUserId}`)
        .set('Authorization', `Bearer ${limitedToken}`);
      expect(res.status).toBe(403);
      expect(res.body.message).toContain('没有操作权限');
    });

    it('admin 豁免按钮权限校验(复用既有会话,避免单端登录顶号)', async () => {
      const res = await server
        .delete(`/api/system/users/${targetUserId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
    });
  });

  describe('数据权限(数据范围)', () => {
    it('仅本人范围的受限用户列表只含自己', async () => {
      const res = await server
        .get('/api/system/users?pageNum=1&pageSize=10')
        .set('Authorization', `Bearer ${limitedToken}`);
      expect(res.status).toBe(200);
      const list = res.body.data.list;
      expect(list).toHaveLength(1);
      expect(list[0].username).toBe(limitedUsername);
    });
  });

  describe('菜单语义校验', () => {
    it('页面类型缺组件地址时返回 400', async () => {
      const res = await server
        .post('/api/system/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          index: 99,
          parentId: 0,
          path: '/e2e-page',
          name: 'e2ePageMenu',
          type: 1,
          meta: { icon: 'Menu', title: 'E2E页面' },
          status: true,
        });
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('组件地址');
    });
  });

  describe('Excel 导出', () => {
    it('用户导出返回 xlsx 文件流', async () => {
      const res = await server
        .post('/api/system/users/export')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      // 导出接口 @Res() 直写文件流,HTTP 状态为 Nest POST 默认 201
      expect(res.status).toBe(201);
      expect(res.headers['content-type']).toContain('spreadsheetml');
      // xlsx 是 zip 格式,PK 魔数(supertest 对二进制的 body 可能是 Buffer 或字符串)
      const head = Buffer.isBuffer(res.body)
        ? res.body.subarray(0, 2).toString()
        : String(res.text ?? '').slice(0, 2);
      expect(head).toBe('PK');
    });
  });

  describe('仪表盘', () => {
    it('stats 返回统计卡片与 7 天登录趋势', async () => {
      const res = await server
        .get('/api/system/dashboard/stats')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.userTotal).toBeGreaterThan(0);
      expect(res.body.data.loginTrend).toHaveLength(7);
    });
  });

  describe('登录锁定', () => {
    it('连续错密码达上限后锁定,正确密码也被拒', async () => {
      // 5 次错误密码(默认上限 5)
      for (let i = 0; i < 5; i++) {
        const res = await login(lockUsername, 'wrong-password');
        if (res.status !== 401) {
          throw new Error(
            `第 ${i + 1} 次异常响应 ${res.status}: ${res.body.message ?? ''}`,
          );
        }
        expect(res.status).toBe(401);
      }
      // 第 6 次:正确密码也因锁定被拒
      const locked = await login(lockUsername, 'e2e_lock123');
      expect(locked.status).toBe(401);
      expect(locked.body.message).toContain('账号已锁定');
      // 锁定计数 key 有 10 分钟 TTL,自动过期后恢复,无需清理
    });
  });
});
