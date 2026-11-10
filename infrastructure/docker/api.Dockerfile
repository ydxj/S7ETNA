# S7ETNA API image (multi-stage). Build from the repository root:
#   docker build -f infrastructure/docker/api.Dockerfile -t s7etna-api .
FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter @s7etna/api... \
 && pnpm build:packages \
 && pnpm --filter @s7etna/api exec prisma generate \
 && pnpm --filter @s7etna/api build

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S s7 && adduser -S s7 -G s7
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/packages ./packages
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/prisma ./prisma
COPY --from=build /repo/apps/api/package.json ./package.json
USER s7
EXPOSE 4000
# Apply migrations, then start. Secrets come from the environment (never baked into the image).
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
