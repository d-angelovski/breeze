# Architecture

Status: proposed, before implementation.

## Goals

Correct race results despite retries, arbitrary HTTP delivery order, and timer resets. Durable local storage, simulator traffic while the API is running, simple reviewer experience on amd64/arm64. Provide one season-level business insight if core correctness is complete. Non-goals: production authentication, distributed ingestion, high-throughput benchmarking, elaborate UI, weather integration.

## Context and components

```mermaid
flowchart LR
  C[Club / reviewer] -->|POST /events| A[NestJS API]
  S[Standalone timer simulator] -->|POST /events| A
  C -->|GET race results| A
  A --> P[(PostgreSQL named volume)]
  A -. optional analytics .-> C
```

Use a modular monolith and a lightweight append-only fact model, not a full event-sourcing framework. Writes store facts and acknowledge only after commit. Reads derive results from a consistent snapshot of race, arrival and clock facts. Reprocessing is inherent: late facts need no worker or invalidation protocol. This trades read cost for simple deterministic correctness at club scale.

### Stack

Node.js supported LTS, TypeScript strict, NestJS, TypeORM with PostgreSQL, Zod, pnpm workspace, Jest/Supertest, Docker Compose. Pin compatible versions and lock dependencies when scaffolding; versions are deliberately not preselected here. Swagger is optional. Use official multi-architecture Node and PostgreSQL images, ideally Debian slim for Node to reduce native dependency issues. No forced `platform: linux/amd64`.

## Layout (target, not yet implemented)

```text
apps/
  api/
    src/
      main.ts
      app.module.ts
      config/
      database/             # datasource, migrations
      health/
      events/               # HTTP ingest, dispatch, persistence
      races/                # results HTTP, orchestration, pure ranking
      timers/               # pure clock reconstruction, timeline access
      pigeons/              # ring identity graph, if analytics implemented
      analytics/            # optional season reliability
    test/                   # HTTP + PostgreSQL tests
    Dockerfile
  simulator/
    src/                    # scenario generation, scheduler, retry client
    Dockerfile
packages/
  protocol/                 # shared schemas and inferred wire types
scripts/
  verify.sh
  # optionally a dedicated persistence smoke test
compose.yaml
pnpm-workspace.yaml
package.json
pnpm-lock.yaml
AGENTS.md
CLAUDE.md
docs/
README.md
```

Feature modules encapsulate providers. `EventsModule` owns ingestion and fact storage. `RacesModule` imports exported fact reader and timer timeline functions/services; it never calls the ingestion controller. `TimersModule` owns pure clock resolution (could be a plain feature folder until it needs providers). `AnalyticsModule` reuses the race results domain and pigeon identity graph. Avoid empty modules and unnecessary generic abstraction. Shared protocol package imports neither Nest nor ORM.

## Write path and storage

A minimal schema with three fact tables is enough. Normalization is not required for nested race metadata at this scale.

| Table | Columns (illustrative) | Constraints / indexes |
|---|---|---|
| `races` | `race_id` text, `release_at` numeric (epoch ms), `entries` jsonb, `distances_m` jsonb, `received_at` timestamptz | PK `race_id` |
| `timer_events` | `timer_id` text, `seq` bigint, `type` text, `clock` numeric (epoch ms), `race_id` nullable text, `ring` nullable text, `true_time` nullable numeric (epoch ms), `received_at` timestamptz | PK `(timer_id, seq)`; index on `race_id` for arrivals; check constraints for type-specific required fields |
| `ring_replacements` | `old_ring` text, `new_ring` text, `received_at` timestamptz | PK `(old_ring, new_ring)` |

Use `bigint` safely: validate protocol sequence as safe integer and handle PostgreSQL bigint string conversion explicitly; compare numerically. Do not impose a foreign key from timer arrival to race, as arrival may precede registration. Do not add a `timer_id -> loft_id` mapping not present in the protocol. Each persisted event retains its validated original semantic fields; optional raw JSON is unnecessary. `received_at` is diagnostic only. Store wire instants as exact decimal epoch milliseconds (D09). Read PostgreSQL numeric values as decimal strings. For clock correction and elapsed time, scale the values involved to a common integer unit before adding, subtracting or comparing them. This preserves fractional seconds through persistence and replay. The database can use ordinary timestamps for diagnostic receipt times.

Ingestion: validate shape -> dispatch by type -> atomic INSERT ON CONFLICT DO NOTHING -> if existing compare canonical semantic fields -> acknowledge identical retry or reject conflict with 409. Compare typed values independent of JSON key order and equivalent UTC formatting. For race entries normalize order by ring and validate uniqueness; distance map equality independent of key order. Do not use an upsert that overwrites facts. Transactions and constraints protect concurrent writers; use the transaction's own manager where needed. Treat missing associated facts as valid, not a conflict. DB failures return non-2xx so sender may retry.

## Read path

1. Open a consistent read-only snapshot (e.g. REPEATABLE READ transaction).
2. Look up the race by ID. Return 404 if the race row is missing. For a known race, select arrivals by the requested race ID and exact entry rings. If there are no candidates, return 200 with `[]`.
3. For the candidate timer IDs, fetch all `power_on` and `clock_check` facts in one batch, across races and on both sides of the candidate sequences. Combine these clock facts with the candidates from step 2. An arrival from another race on the same timer can never enter this ranking.
4. Group by timer, sort numerically by sequence, correct timestamps from segment evidence, then calculate first eligible arrival for each entry and speed.
5. Return only the prescribed response array; no extra fields. Optional diagnostic/analytics endpoints are separate.

Complexity for small datasets: timeline sorting O(n log n) per request over relevant timer histories; eligibility O(n), final ranking O(k log k). Indexing helps candidate retrieval. Future scaling: bounded timeline ranges, materialized projections with replay/invalidation, observability, and possibly archival. Do not implement these prematurely.

## Deployment

Exactly three required Compose services: `api`, `db`, `simulator`. Postgres uses a named volume; `down` without `-v` preserves state. DB readiness via health check, API migrations before listening/readiness, simulator waits for API health and retries transient errors. Expose API on host port 3000 (configurable); DB need not be exposed publicly. Use service DNS inside Compose; no local cloud credentials or external services. Bind API on 0.0.0.0. Handle SIGTERM and stop loops gracefully. Separate evaluator/simulator data by stable `sim-` identifiers; never require evaluator to stop simulator. Docker build and runtime must resolve shared workspace code correctly; test on available architecture, document untested platform.

## Additional business feature (after required work)

Proposed: season pigeon reliability (`GET /analytics/pigeon-reliability`, separate from required API). Group rings into unambiguous identity chains, count distinct entered races and races with valid arrivals, calculate returned/entered ratio. Include sample size and unresolved race caveat; distinguish unverified from known no-return (no race closure signal exists). Call it observed return rate, not definitive losses. Late replacements recalculate historical identity groups. See protocol and decisions. Timer anomaly reporting remains a possible extension, not a second required feature.

## References

- Assignment: https://tl-brief-a01fqoiw2rhoy8.pages.dev/
- Nest modules: https://docs.nestjs.com/modules
- Nest providers: https://docs.nestjs.com/providers
- Nest TypeORM: https://docs.nestjs.com/techniques/database
- Nest configuration: https://docs.nestjs.com/techniques/configuration
- Nest testing: https://docs.nestjs.com/fundamentals/testing
