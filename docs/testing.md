# Testing and verification

These are target tests, not executed tests. Use Jest for pure domain and service tests; Supertest with real isolated PostgreSQL for HTTP and persistence. Keep tests deterministic and independent of simulator activity. Pure domain tests run offline. HTTP and persistence tests use the local Compose network and an isolated PostgreSQL database.

## Required acceptance fixtures

Use release `2026-06-01T09:00:00Z` unless stated otherwise. Register A at loft L1, distance 60,000 m; B at loft L2, distance 90,000 m.

| Case | Facts / expected result |
|---|---|
| Basic result | A arrives 10:00 -> 1000; B arrives 10:15 -> 1200; B before A. |
| Repeated visits | A at 08:59, 09:00, 10:00, 10:30 -> only 10:00 counts, 1000. |
| Unregistered ring | C at 09:10 -> omitted. |
| Duplicate retries | Repeat identical race and timer event many times, including concurrent requests -> success, one fact per identity, unchanged results. |
| Conflict | Same timer/seq with different payload/type -> 409, original remains. Conflicting race definition -> 409. |
| Reordered race | Ingest arrival before race -> accepted; after race ingestion output correct. |
| Reset and late check | A reset seq 10 at 1970-01-01 00:00 UTC, arrival seq 11 at 00:15, check seq 12 at 00:30 true 10:00 -> A at 09:45 -> 1333.33. Before check, A unresolved. |
| Multiple resets | Second reset before new arrival; first segment check must not repair second segment. Give different offsets, assert each independently. |
| Late reset | Arrival initially treated as initial clock; later lower-seq power_on makes arrival unresolved until appropriate check. |
| Check before arrival | Check can correct later arrivals in same segment; equal offsets from multiple checks okay. |
| Inconsistent checks | Different offsets in one post-reset segment -> unresolved. |
| Multiple timers | Same sequence on two timers valid; offsets and resets never cross timer IDs. |
| Numeric ordering | Sequences 2, 10, 11 sort numerically, not lexically. Gaps do not block processing. |
| Signed sequence across a reset | On one timer, ingest a reset at seq −3 (clock 00:00), an A arrival at seq −2 (00:15), and a check at seq 0 (00:30, true 10:00), in reverse delivery order. All POSTs return 204. A resolves to 09:45 and scores 1333.33. |
| Same timer and ring across races | Enter A in R1 and R2 at L1 with the default release. One timer records A for R2 at 09:30 and R1 at 10:00. R1 returns only A at 1000 and R2 returns only A at 2000. |
| Fractional UTC and replay | Register A at distance 1 m with release `09:00:00.000400Z`. An arrival exactly at release yields `[]`. A second arrival at `09:00:00.0005Z` yields A at 600000. Retry that identity with `.000500Z` → 204. Change it to `.0006Z` → 409, and the score stays 600000. |
| Earliest corrected arrival | A later-received earlier true timestamp supersedes an existing slower arrival. |
| Ring changes | Race 1 entry A; replacement A->A2 arrives late; race 2 entry A2. Race 1 remains A, race 2 remains A2; optional season identity merged. Unregistered A2 in race 1 does not count. |
| Precision | 60,000 m / 45 min -> 1333.33. Raw speed determines ordering when displayed speed ties. Exact raw tie uses ring order. |
| Unknown/empty | GET an unknown race → 404. POST its registration and immediately GET it before posting any arrivals → 200 with `[]`. An unregistered arrival alone also leaves the response at 200 with `[]`. |
| Malformed | Missing required field, invalid UTC, unknown type, duplicate registration ring, invalid distance -> 400 and no writes. |

## Order independence

Create a fixed, independently calculated fixture including all event types, multiple timers, resets, delayed checks, race metadata, unregistered arrivals and duplicates. Run original ordering and at least 20 seeded permutations (plus reverse order) on isolated state. Compare full final result arrays to explicit expected arrays, not only one execution to another. If implementing analytics, compare final analytics too. Keep conflict tests separate: contradictory payloads are not guaranteed to be order-independent.

## Persistence and integration

- Apply actual committed migrations to an empty test DB. Exercise HTTP endpoints with Nest application setup matching production. Check exact response fields, numeric types and status codes.
- Verify database uniqueness under concurrent replay, distinct timers with same sequence, durable writes before acknowledgement, and rejection of conflicts without mutation.
- Test across restart: ingest a known evaluator-namespaced scenario, capture result, `docker compose down` (no `-v`), then `docker compose up -d`, wait for readiness, compare same result. Simulator must not affect the fixture. Use separate Compose project/volume for this check; clean up only that test project when explicitly safe.
- Prove a late event changes results without a cache or restart. Verify a result request uses a consistent snapshot by inspection or targeted concurrent test.

## Optional feature tests

If implemented, test identity chains, reverse delivery, duplicate edge, isolated rings, cycle, fork, merge, same-race alias ambiguity, late replacement, entered/returned counts and provisional/unresolved qualifiers. Do not invent closed-race status.

## Reviewer verification script

Implement `scripts/verify.sh` with fail-fast behavior and actionable errors. Document prerequisites and exact commands. It should wait for API readiness with timeout, POST an isolated deterministic scenario, assert expected results and duplicate/reorder behavior, and exit nonzero on failure. Run assertions and the PostgreSQL-backed test suite through Compose using the project images. Document a Docker-only path that works on a clean reviewer machine. Host pnpm commands are a developer convenience. Keep smoke test separate from expensive tests and avoid destroying existing volumes. Root README must describe real commands, not unimplemented targets.

## Definition of done

Required endpoints and fixtures pass; clean clone builds and runs with Docker; named-volume restart checked; simulator sends protocol traffic; test commands documented; repository explains decisions and AI work; actual amd64/arm64 verification status recorded. At four hours stop and clearly list missing or failed items.
