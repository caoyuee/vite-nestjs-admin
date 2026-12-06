FROM docker.io/library/node:22-alpine AS builder

WORKDIR /app

COPY package.json pnpm-lock.yaml prisma.config.ts pnpm-workspace.yaml ./
COPY prisma ./prisma
# prisma.config.ts 的 env('DATABASE_URL') 需要变量存在(generate 不连库)
ENV DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/placeholder
RUN corepack enable && pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

FROM docker.io/library/node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY package.json pnpm-lock.yaml prisma.config.ts pnpm-workspace.yaml ./
COPY prisma ./prisma
ENV DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/placeholder
# 运行时无需依赖构建脚本(prisma client 已随 dist 复制)
RUN corepack enable && pnpm install --prod --frozen-lockfile --ignore-scripts

COPY --from=builder /app/dist ./dist

RUN mkdir -p resource/upload

EXPOSE 3000

CMD ["node", "dist/main.js"]
