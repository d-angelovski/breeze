# Breeze

Breeze is a pigeon-racing application in development. The pnpm workspace contains the API in `apps/api`, the timer simulator in `apps/simulator`, and their shared wire contract in `packages/protocol`. At this stage both app entry points load the shared package and exit.

## Workspace checks

Use Node.js 24.22.1 (also pinned in `.nvmrc`) and pnpm 10.34.7. With that version of Node installed, `corepack enable pnpm` makes the package manager pinned in `package.json` available. From the repository root, run:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm build
pnpm test
```

The build emits JavaScript into each package’s `dist/` directory. Jest checks that the compiled API and simulator can resolve the shared protocol by name. PostgreSQL-backed HTTP tests are scheduled for the ingestion and results tasks. See the [implementation epic](docs/implementation-epic.md) for their acceptance checks.
