FROM node:24.22.1-bookworm-slim AS workspace
WORKDIR /workspace
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/simulator/package.json apps/simulator/
COPY packages/protocol/package.json packages/protocol/

FROM workspace AS build
RUN pnpm install --frozen-lockfile
COPY tsconfig.json ./
COPY packages/protocol packages/protocol
COPY apps/simulator apps/simulator
RUN pnpm --filter @breeze/simulator... run build

FROM workspace AS runtime
ENV NODE_ENV=production
RUN pnpm --filter @breeze/simulator... install --prod --frozen-lockfile
COPY --from=build /workspace/packages/protocol/dist packages/protocol/dist
COPY --from=build /workspace/apps/simulator/dist apps/simulator/dist
USER node
CMD ["node", "apps/simulator/dist/main.js"]
