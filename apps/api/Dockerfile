FROM node:24.22.1-bookworm-slim AS workspace
WORKDIR /workspace
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/protocol/package.json packages/protocol/

FROM workspace AS build
RUN pnpm install --frozen-lockfile
COPY tsconfig.json ./
COPY packages/protocol packages/protocol
COPY apps/api apps/api
RUN pnpm --filter @breeze/api... run build

FROM workspace AS tests
COPY apps/simulator/package.json apps/simulator/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @breeze/protocol run build
CMD ["pnpm", "exec", "jest", "--selectProjects", "e2e", "--runInBand"]

FROM workspace AS runtime
ENV NODE_ENV=production
RUN pnpm --filter @breeze/api... install --prod --frozen-lockfile
COPY --from=build /workspace/packages/protocol/dist packages/protocol/dist
COPY --from=build /workspace/apps/api/dist apps/api/dist
COPY --from=build /workspace/apps/api/public apps/api/public
USER node
EXPOSE 3000
CMD ["node", "apps/api/dist/main.js"]
