FROM docker.io/library/node:22-alpine AS builder

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
# preinstall 引用构建上下文外的 ../scripts/check-pnpm.js,容器构建时移除
RUN node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('./package.json','utf8'));delete p.scripts.preinstall;fs.writeFileSync('./package.json',JSON.stringify(p,null,2))"
RUN corepack enable && pnpm install --frozen-lockfile

COPY . .
ENV VITE_API_URL=/api
RUN pnpm run build

FROM docker.io/library/nginx:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
