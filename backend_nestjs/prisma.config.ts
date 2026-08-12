const { defineConfig, env } = require('prisma/config');
const { config: loadEnv } = require('dotenv');

// 按运行环境加载与 NestJS ConfigModule 相同的 env 文件，供 CLI 读取 DATABASE_URL。
// 注意：Prisma CLI 不会自动加载 .env.development，必须在此显式加载。
loadEnv({
  path:
    process.env.NODE_ENV === 'production'
      ? '.env.production'
      : '.env.development',
});

module.exports = defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
