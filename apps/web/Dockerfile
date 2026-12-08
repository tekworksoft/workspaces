# syntax=docker/dockerfile:1
# Build from the repository root: docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=... .
FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_API_URL
ARG VITE_OAUTH_PROVIDERS=
ARG VITE_SALES_EMAIL=
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @taskforge/web...
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @taskforge/shared build && pnpm --filter @taskforge/web build

FROM nginx:1.29-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
