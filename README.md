# Vite NestJS Admin

这是一个前后端一体的后台管理项目，包含 Vue 3 前端和 NestJS 后端。项目用于构建管理后台、系统权限、用户角色、菜单、字典、日志、上传和数据展示等常见后台能力。

## 已实现功能

- **认证与用户**：登录验证码（Redis 存储，多实例共享；系统参数可开关：`system.login.captchaEnabled`、类型切换 `system.login.captchaType`）、JWT（Redis 会话比对，登出/强退立即失效）、登录失败锁定（阈值走系统参数：`system.login.maxFailCount`/`system.login.lockMinutes`）、会话滑动续期（7 天无操作过期）、当前用户资料与改密、密码复杂度校验（≥6 位且含字母和数字）
- **组织管理**：用户、岗位、部门、角色、菜单、按钮权限
- **数据权限**：角色可配置数据范围（全部/自定义部门/本部门/本部门及以下/仅本人），用户、登录日志、操作日志、公告、文件列表按范围过滤
- **权限缓存**：按钮权限/数据范围/菜单树/字典数据统一走 Redis 缓存（TTL 5 分钟），角色授权、按钮权限、用户、菜单、字典变更时自动失效
- **菜单可见性**：列表/详情接口按角色可见菜单校验（`@RequireMenu`），越权访问返回 403
- **在线用户**：查看当前在线会话（用户/IP/浏览器/登录时间），支持强制下线
- **按钮权限**：权限标识挂菜单管理维护，角色授权按菜单分组勾选；页面按钮 `v-auth` 显隐 + 后端守卫接口级校验（admin 豁免）
- **首页仪表盘**：统计卡片（用户/公告/在线/登录/操作/任务）与近 7 天登录趋势图
- **端到端测试**：`pnpm test:e2e`（幂等，需后端 dev 运行中），固化登录/权限/强退/Excel/锁定等核心场景
- **CI**：GitHub Actions 双端并行流水线（lint/单测/build），e2e 本地执行
- **缓存监控**：Redis 运行信息（版本/内存/命中率）与业务缓存 key 查看、白名单内清理
- **Excel 导入导出**：全部列表导出 xlsx（遵循数据权限）；用户管理支持模板下载与批量导入（校验失败整体回滚并返回错误明细）
- **字典**：两级字典（字典类型 + 字典数据），一个类型下可维护多个键值对
- **日志**：系统文件日志、登录日志、操作日志（写操作自动记录；支持请求参数全文搜索与耗时区间筛选）
- **公告**：富文本公告发布/下线/置顶，首页展示已发布公告；用户级已读状态（Header 铃铛未读角标）
- **系统参数**：系统级键值配置，提供代码读取能力
- **定时任务**：在线 CRUD（新增/编辑/删除/启停），动作类型含操作日志/登录日志/临时文件/执行日志清理（可配保留天数），动态 cron 注册与执行日志
- **上传**：图片、视频等文件上传，静态资源服务

## 项目结构

```text
.
├── fronted_vite/       # Vue 3 + Vite 管理后台前端
├── backend_nestjs/     # NestJS + Prisma 后端 API 服务
├── docs/               # 项目文档和接口契约
├── .agents/            # AI 协作规则和技能文档
├── .codex/             # Codex 本地配置目录，当前规则统一放在 AGENTS.md
├── AGENTS.md           # AI 编码代理项目规则入口
└── docker-compose.yml  # PostgreSQL、Redis 等本地服务编排
```

## 技术栈

### 前端

- Vue 3
- Vite / rolldown-vite
- TypeScript
- Pinia
- Vue Router
- Element Plus
- Axios
- ECharts
- SCSS

### 后端

- NestJS 11
- TypeScript
- Prisma 7（Prisma Client + driver adapter 连接 PostgreSQL）
- PostgreSQL
- Redis / ioredis
- JWT / Passport
- @nestjs/schedule 定时任务
- Swagger
- Winston
- Jest

## 环境要求

- Node.js 18+
- pnpm 10.20.0+
- PostgreSQL 18+（compose 使用 postgres:latest，18+ 数据卷挂载 `/var/lib/postgresql`）
- Redis 6.0+

本地初始化后内置演示账号：`admin / admin123`（超管，数据权限与按钮权限豁免）、`limited / limited123`（受限演示角色，仅用户编辑权限）。

本项目统一使用 `pnpm`，不要使用 `npm` 或 `yarn` 安装依赖。

## 安装依赖

```bash
cd fronted_vite
pnpm install

cd ../backend_nestjs
pnpm install
```

## 启动开发环境

启动前端：

```bash
cd fronted_vite
pnpm dev
```

启动后端：

```bash
cd backend_nestjs
pnpm start:dev
```

前端启动和后端启动脚本都会先执行 TypeScript 与 ESLint 检查。

## 构建

构建前端：

```bash
cd fronted_vite
pnpm build
```

构建后端：

```bash
cd backend_nestjs
pnpm build
```

## 常用命令

### 前端

```bash
pnpm check         # TypeScript + ESLint 检查
pnpm lint          # ESLint 自动修复
pnpm format        # Prettier 格式化
pnpm build         # 检查并构建
```

### 后端

```bash
pnpm check          # TypeScript + ESLint 检查
pnpm lint           # ESLint 自动修复
pnpm format         # Prettier 格式化
pnpm test           # Jest 单元测试
pnpm build          # 检查并构建
pnpm prisma:push    # 推送 prisma/schema.prisma 变更到数据库
pnpm prisma:generate # 重新生成 Prisma Client（src/generated/prisma）
```

## 接口规范

后端 JSON 接口统一返回：

```ts
{
  code: number;
  message: string;
  data: T | null;
}
```

分页响应统一为：

```ts
{
  list: T[];
  total: number;
  pageNum: number;
  pageSize: number;
}
```

接口路由、HTTP 方法、参数位置和前后端契约规则请看：

- `docs/API_CONTRACT_RULES.md`

## 开发规则

AI 编码代理和后来维护者请先阅读：

- `AGENTS.md`

更细的规则来源：

- `.agents/rules/code-rules.md`
- `.agents/rules/superpowers-zh.md`
- `docs/API_CONTRACT_RULES.md`

核心原则：

- 先查阅现有接口和规则，再写代码。
- 前端 API 必须对应真实后端接口。
- 后端没有接口时，按语义补齐后端接口，不在前端伪造契约。
- 新代码尽量避免 `any`，优先写清楚类型。
- 不擅自新增依赖。
- 完成前运行与改动范围匹配的检查命令。

## API 文档

后端启动后可访问 Swagger 文档：

```text
/swagger/docs
```

## Git 提交

提交格式：

```text
<type>(<scope>): <subject>
```

示例：

```text
feat(frontend): 添加登录验证码
fix(nestjs): 修复认证依赖注入
docs(shared): 更新项目规则
```

## 说明

本仓库当前包含较多示例页面、地图、图表和 WebGL 相关能力。修改这些页面时，请优先复用已有依赖和工具，避免引入新的技术栈。
