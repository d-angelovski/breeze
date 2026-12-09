# AGENTS.md — Breeze

## Mission and authority

Build a small, reproducible pigeon-racing application for the Tech Lead AI-driven assignment. Optimize for correct protocol results, deterministic behavior under unreliable delivery, and ease of review. The assignment is the source of truth: https://tl-brief-a01fqoiw2rhoy8.pages.dev/.

Before making changes read [architecture](docs/architecture.md), [protocol](docs/protocol.md), [decisions](docs/decisions.md), [testing](docs/testing.md), and the [implementation plan](docs/implementation-plan.md). If an ambiguity is discovered, record the decision and a test; do not silently change the protocol. Keep the four-hour total time limit in mind. Stop at the deadline and document omissions. Never claim a test or command succeeded unless it was executed successfully.

## Stack and scope

- TypeScript strict mode; Node.js supported LTS; NestJS; PostgreSQL; TypeORM; Zod; pnpm workspaces; Jest and Supertest; Docker Compose.
- Modular monolith, separate simulator process and database, one shared protocol package. No Redis, queues, CQRS framework, microservices, cloud dependencies, or frontend framework without an explicit decision.
- Required HTTP routes are exactly `POST /events` and `GET /races/:race_id/results` (no global `/api` prefix). Do not change wire names, response shape, or require authentication.
- Prioritize core correctness and automated tests. Optional season pigeon reliability analysis only after the core works. UI is not evaluated; Swagger or a minimal UI is sufficient if time remains.

## NestJS engineering conventions

- Organize by business feature: `events`, `races`, `timers`, `pigeons`, optionally `analytics`; `database`, `config`, `health` are infrastructure. Each feature owns its providers, DTOs/adapters, entities as needed, and tests. Keep `AppModule` a composition root.
- Use explicit module imports/exports and constructor injection with `private readonly` dependencies. Prefer singleton providers; no service locators, mutable singleton request state, circular imports, or `forwardRef` as a design shortcut. Export only needed public services.
- Controllers own routing, parsing and HTTP response mapping only. Services orchestrate use cases and transactions; domain functions own calculation and rules. Domain code must not depend on NestJS, ORM entities, HTTP, environment variables or current wall-clock time.
- Keep data access in feature persistence adapters or focused injectable repositories where useful; inject TypeORM repositories via `@InjectRepository` and `TypeOrmModule.forFeature`. Do not create generic base repositories or interfaces for every class. Avoid Active Record, hidden ORM hooks for business decisions, and unnecessary eager relations.
- Validate external input at the boundary using the shared Zod discriminated union and a Nest pipe (or compatible built-in schema pipe if the installed Nest version supports it). Do not rely on TypeScript type annotations for runtime validation or stack overlapping validators. Reject malformed input with HTTP 400; accept valid events with missing related facts. Keep request/response contracts separate from entities and serialize explicitly. Avoid `@Res()` unless needed.
- Use typed, validated configuration through `@nestjs/config`, fail on invalid required settings, and use `TypeOrmModule.forRootAsync`. Avoid direct environment access across business code. Keep local compose defaults non-secret and never commit real credentials.
- Use `@Injectable()`, `@Controller()` and idiomatic module metadata; do not instantiate injected services manually. Use Nest's Logger (context per class); include identifiers and conflict reasons, not noisy entire payloads. Let Nest handle normal exceptions; map known failures to appropriate HTTP status; never swallow unexpected failures or respond 2xx before durable commit.
- TypeORM: `synchronize: false` in every environment. Commit migrations and apply before readiness. Use parameterized queries, explicit indexes, constraints and atomic insert/conflict handling. For multi-write use cases, use the same transaction-scoped manager throughout; no global repositories inside transactions. Keep database errors meaningful and distinguish duplicate replay from conflicting content.
- Results read a consistent database snapshot across multiple queries (read-only REPEATABLE READ or one SQL statement). Do not introduce caches that can stale after late facts.
- Enable shutdown hooks, bind HTTP on `0.0.0.0` in containers, expose readiness after DB and migrations, and close resources on SIGTERM. Avoid special Linux-only assumptions.

## TypeScript and code quality

- Strict types; avoid `any`, unsafe casts, non-null assertions, broad exception catches and unexplained magic numbers. Treat untrusted payloads as `unknown` until parsed. Use discriminated unions, exhaustive checks, explicit return types for public domain functions and stable DTOs.
- `camelCase` for internal variables/functions; `PascalCase` for types/classes; kebab-case filenames; preserve protocol `snake_case` at boundaries. Prefer small cohesive functions; no speculative abstractions. Comments explain why, not what. Store timestamps as UTC instants; compare epoch milliseconds; round only at output.
- Use the committed formatter/linter, lockfile, and existing conventions. Pin compatible dependencies; do not introduce a package solely for a trivial helper. Use `pnpm`, not a second package manager.

## Data integrity — non-negotiable

- Append validated facts; never discard a legitimate event because a race/clock check/replacement has not arrived. Use database uniqueness `(timer_id, seq)` across all timer event types and canonical equality for retries. Conflicting payload for same identity is a conflict, not an update.
- Process timer chronology by sequence, not HTTP reception order. Segment per `power_on`; pre-first reset clock is correct; post-reset segment without a check is unresolved. A later check corrects earlier arrivals in the same segment only. Never use wall-clock reception time to repair timer time.
- Race results use first strictly post-release corrected arrival for each exact registered ring, the registered loft's distance, raw speed sorting and two-decimal output. Ignore unregistered rings. Never merge ring aliases into a single race result; replacements occur between races and serve season identity analytics. Output original entry ring.
- Keep simulator independent, use shared wire schemas, generate stable identities and reproducible scenarios, retry identical bodies, and exercise delayed, duplicate and reordered events. Simulator must not affect evaluator race IDs.

## Tests and completion

- Add unit tests with explicit expected values for every clock/result rule, and integration/E2E tests against actual PostgreSQL for persistence, deduplication, conflicts, HTTP contract and reordering. Do not replace persistence verification with mocks or SQLite. Use `@nestjs/testing` for module/service tests as needed, Supertest for HTTP, and pure unit tests for domain functions.
- Test names state behavior. Keep fixtures deterministic, isolated and independent of real time or simulator traffic. Never weaken assertions to pass an implementation. Test behavior rather than incidental internals.
- Target root commands (implement during scaffold): `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`, `pnpm build`, `docker compose up --build`, `./scripts/verify.sh`. Update README with actual commands and prerequisites; verify from a clean clone.
- Preserve volumes on `docker compose down`. Never run `down -v` on the user's database. Destructive reset commands may only target an explicitly isolated test database.

## Working with AI agents

- Read existing files and git status before editing; do not overwrite user changes. Outline a small plan, implement one vertical slice, test, inspect the diff and report commands/results/limitations. Coordinate file ownership across concurrent agents; no unreviewed changes to shared protocol or migrations.
- Keep architecture decisions and assumptions current. Append factual entries to `docs/ai-workflow.md` with task, actual agent/tool, review decisions, verification and known gaps. Never fabricate a transcript or test outcome.
- Keep commits focused if authorized; do not squash, force-push, amend others' commits, or commit secrets. Do not add unrelated features or refactor outside scope. At deadline stop and list remaining work.
