# AI-assisted engineering log

This is a factual work log, not a prewritten claim of completed implementation. Initial documentation was drafted with ChatGPT assistance from the assignment and official NestJS guidance. No implementation or test execution is asserted by this initial document.

## Workflow

1. Human lead defines scope, invariants, acceptance criteria and allowed architecture.
2. Agent reads canonical instructions, relevant docs and current code, proposes a bounded change.
3. Agent implements a small slice; tests are independently checked against known answers.
4. Lead or independent agent reviews diff, protocol compliance, assumptions, failure cases and unnecessary complexity.
5. Run appropriate checks and record outcomes, then commit if authorized. Preserve original Git history.

## Activity entries (append as work actually happens)

| Time / elapsed | Agent/tool and task | Files / decisions | Review and corrections | Commands and actual results | Remaining work |
|---|---|---|---|---|---|
| Initial design | ChatGPT — proposed architecture and agent instructions | AGENTS.md, CLAUDE.md, docs/ | Pending human review | No application tests run | Scaffold and implement |
| 2026-12-09 | Codex reviewed the design against the published Ukrainian brief | Architecture, protocol, D09, acceptance fixtures and delivery plan | Clarified race-scoped arrivals, signed sequences and fractional UTC. Moved required delivery checks ahead of analytics. | Retrieved the brief with curl. Python decimal calculations matched the new fixture scores. Relative Markdown links resolved. | Documentation only. No application or test suite exists yet. Git status reported no repository in this checkout. |
| 2026-12-09 | Codex wrote the implementation epic | docs/implementation-epic.md and docs/README.md | Ordered required delivery before optional analytics and linked each task to an observable outcome. | Python verified 11 consecutive tasks with one acceptance check each, the example standings and local document links. | Implementation and runtime checks are pending. |
| 2026-12-09 | Codex scaffolded epic task 1 on macOS arm64 | Root tooling, three pnpm workspaces, lockfile, README and Jest import checks | Started Git history with the existing design. Pinned the installed Node 24.22.1 and pnpm 10.34.7. Initial Biome check included the existing Markdown tables. Scoped it to project code and configuration. | In a fresh clone of `18cb647`, `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck` and `pnpm build` passed. Both compiled entry points ran. `pnpm test` passed both workspace import tests. | Shared schemas, running services and database-backed HTTP tests belong to later tasks. |
| 2026-12-09 | Codex implemented epic task 2 | Shared Zod schemas, semantic equality, API parser, simulator serializer and unit tests | Preserved fractional UTC digits and opaque loft keys. Checked race retries with reordered entries and distance keys, extra fields, and equivalent UTC spellings. | Frozen install, lint and strict typecheck passed. `pnpm test` built all three workspaces and passed 49 tests in two suites, including the simulator-to-API round trip. | HTTP status mapping and durable conflict handling are scheduled for ingestion. |
| 2026-12-09 | Codex implemented epic task 3 and ran Docker Compose on linux/arm64 | Nest bootstrap, typed config, readiness controller, TypeORM migration, Dockerfile, Compose, README and storage check | Started Docker Desktop. The initial Nest 12 dependencies failed CommonJS typechecking. Nest 11 with TypeORM 0.3 passed. Both Docker build stages use the frozen lockfile. | `./scripts/check-storage.sh` passed on PostgreSQL 17.12. Catalog checks found all three tables, the composite timer PK and partial arrival index. HTTP readiness, the marker row and one migration record survived API restart. A separate run observed 503 during database shutdown and 200 after recovery. Frozen install, lint, typecheck, build and 49 Jest tests passed. | Test projects stopped with volumes retained. amd64 runtime and ingestion remain pending. |
| 2026-12-09 | Codex implemented epic task 4 | Events module, PostgreSQL fact writes, exact epoch conversion, shared entry ordering, Supertest and isolated Compose test runner | Checked replay against the committed row using a fresh READ COMMITTED statement. Tested an actual deferred COMMIT failure. The first runtime replay probe reused a dynamic host port after restart. Looking up the current port fixed the probe. | Frozen install, lint, typecheck, build and 49 unit tests passed. All six PostgreSQL E2E tests passed, including 36 concurrent requests over three identities. The runtime image preserved the exact stored arrival across Compose down/up and acknowledged a retry after API restart. | Race clock resolution and standings are later tasks. |
| 2026-12-09 | Codex implemented epic task 5 | Pure timer resolver, exact decimal clock arithmetic and resolver unit tests | Applied D04 per timer and reset segment. Verified that late evidence can invalidate an earlier result, and that the signed-sequence example resolves to 09:45 UTC in forward and reverse order. | All 9 targeted clock tests passed. Typecheck, lint and build passed. `pnpm test` passed 58 unit tests and `pnpm test:e2e` passed 6 PostgreSQL ingestion tests. | The race results reader and ranking function belong to task 6. |
| 2026-12-09 | Codex implemented epic task 6 | Pure ranking, PostgreSQL fact reader, results route, README, D07 and standings tests | Used one parameterized SELECT for the snapshot and exact fractions for raw speed order. Documented half-up rounding and tested numeric JSON beyond binary64 precision. | Typecheck, lint and build passed. All 63 unit tests and 14 PostgreSQL E2E tests passed. The basic fixture returned B at 1200 then A at 1000. Another fixture saw both new finishers only after their transaction committed. | Continuous simulator and task 8 permutation coverage remain pending. |
| 2026-12-09 | Codex implemented epic task 7 | Simulator scenario, HTTP sender, Compose service, README, sender tests and isolated Compose acceptance script | A socket-disconnect test exposed a fetch error crossing the Jest realm. Changed the retry check and verified identical request bytes across retries. | Typecheck, lint, 69 unit tests and 14 PostgreSQL E2E tests passed. `./scripts/check-simulator.sh` observed two passes and another after restart. Both races retained their expected standings and the database retained two races, eight timer facts and one replacement. | The full HTTP permutation checks belong to task 8. |
| 2026-12-09 | Codex ran epic task 8 through Supertest and PostgreSQL | Standings E2E tests for delivery permutations, a delayed check and fractional-second retries | Used separate race, timer and replacement identities for each delivery order. Compared each response to independently calculated speeds. Included a second unchecked reset to catch offsets crossing segment boundaries. | The original order, reverse order and seeds 1–20 each returned A at 1333.33 then B at 1200. In the delayed-check fixture the GET changed from an empty array to A at 1333.33. Typecheck and lint passed. `pnpm test` passed 69 tests and `pnpm test:e2e` passed 37 tests. | Clean-clone startup and restart verification belong to task 9. |

When recording a failed command, include its failure and resolution if available. Keep prompts or short useful excerpts where relevant; do not fabricate conversations or add private tokens/credentials. Note trade-offs where the human rejected an agent proposal. If a test or architecture could not be verified before deadline, state it explicitly.

### Task 9 verification, 2026-12-09

Codex added the Docker-only reviewer instructions, the full-workspace Docker test target and the restart smoke check. Since tasks 2–9 were still uncommitted, verification used a clean Git clone of a temporary local snapshot (`7a845b0`). The working repository's branch and index were preserved. The clone had a clean status before and after the runs.

- **Startup.** Plain `docker compose up` started PostgreSQL, the API and the simulator in a separate project on native Linux arm64. The readiness endpoint returned 200 and the simulator completed two passes. The README's demo returned A at 1000 m/min. A second project used an amd64 platform override and the amd64 image digest of the same PostgreSQL release. Under Docker Desktop emulation the API and simulator reported `x64`, PostgreSQL reported `x86_64`, and the simulator standings returned sim-ash at 1333.33 and sim-fern at 1200. Both projects used dynamically assigned ports.
- **Tests.** On arm64, `./scripts/test-e2e.sh --all` passed lint, typechecking, the workspace build, 69 unit tests and 37 PostgreSQL HTTP tests. The standalone E2E, storage and simulator scripts also passed.
- **Persistence.** `./scripts/verify.sh` posted reordered arrivals, a duplicate and the reviewer registration. It saved the complete result, ran `docker compose down`, then recreated PostgreSQL and the API in the same project. Before any process could repost an event, the first reviewer GET matched the saved array with B at 1200 and A at 1000. Verification containers were removed and named volumes retained.

### Task 10 final acceptance, 2026-12-09

Codex checked the delivery against the published brief and reran the reviewer commands in a clean clone of implementation commit `30a4fc1`. This packaging commit descends from the three original commits and captures the previously uncommitted work. The working repository and its index retain their original Git history. The packaging repository also includes the closeout documentation.

| Check | Observed result |
| --- | --- |
| Plain `docker compose up`, native arm64 | HTTP readiness returned 200. The first completed simulator pass put sim-ash at 1333.33 and sim-fern at 1200 m/min. Startup to the checked result took 11 seconds. |
| `./scripts/verify.sh` | The first GET after volume-backed recreation returned the saved two-row standings, B at 1200 then A at 1000. The simulator was stopped and the reviewer had posted no further facts. |
| `./scripts/test-e2e.sh --all` | Lint, strict typechecking and build passed. Jest passed 69 unit tests and 37 PostgreSQL HTTP tests, including original order, reverse order, 20 seeded shuffles and the delayed clock check. The clean-clone sequence of startup, smoke and tests took 43 seconds with local Docker caches. |
| `./scripts/check-storage.sh` | A fresh PostgreSQL volume had all fact tables, timer identity constraint and arrival index. HTTP readiness, marker row and migration history survived an API restart. |
| `./scripts/check-simulator.sh` | Two complete passes and a further pass after simulator restart preserved the expected row counts and standings for both races. |
| amd64 Compose startup under emulation | API and simulator reported x64 and PostgreSQL reported x86_64. Readiness and the complete simulator standings matched arm64. |

The [decision record](decisions.md) explains snapshot reads, replay identity, clock ambiguity and exact-ring ranking. Native amd64 hardware and cold-download timing remain unverified. Optional season reliability analytics remains open. The delivery format is a local archive with Git history because the repository has no remote. The applicant supplies the CV and submits the archive.

### Live dashboard follow-up, 2026-12-09

After the task 10 archive was prepared, the user requested a dashboard based on a visual reference. Codex implemented a responsive page served by the NestJS API, with a race selector, live standings, unresolved clock counts and loft return rates. It uses the existing ranking and clock rules. Race selection survives reloads, and a disconnected browser retains the last successful response with an offline indicator.

The Docker test run passed lint, typechecking, build, 69 unit tests and 38 PostgreSQL HTTP tests. The added fixture followed an unresolved arrival through a late clock check and verified the resulting 50% return rate across two races. Chrome checks covered desktop and mobile layouts, an empty database, selection, automatic updates, offline display and reconnection. The restart smoke check passed. The dashboard is available in the working tree and the running local Compose project.

### Dashboard example races

Codex added three PostgreSQL-backed HTTP tests and an on-demand simulator loader using the same event fixtures. Photo finish checks a five-millisecond lead and an exact tie. Clock dispute checks that contradictory evidence removes a provisional leader while another timer and a later reset segment still score. Midnight flight checks a next-day return, late registration, ignored visits and full replay.

`./scripts/test-e2e.sh --all` passed lint, typechecking, build, 69 unit tests and 41 PostgreSQL HTTP tests. The loader posted the three examples to the running local API twice. Both loads succeeded and the full dashboard response matched across runs. Headless Chrome opened each race link and verified the rendered counters and ring order.

### Original-brief audit, 2026-12-09

Codex retrieved the published Ukrainian assignment and compared its five mandatory runtime requirements, event protocol and submission instructions with the current checkout. The arm64 Docker run of `./scripts/test-e2e.sh --all` passed lint, typechecking, build, 69 unit tests and 41 PostgreSQL HTTP tests. `./scripts/check-simulator.sh` observed two passes and a replay after restart. `./scripts/verify.sh` recovered B at 1200 and A at 1000 on the first reviewer GET after recreation. A separate amd64 Compose project under emulation started all three services and returned sim-ash at 1333.33 and sim-fern at 1200. The runtime uses local containers and public images.

A fresh clone of the working repository at `1f70589` contains the scaffold and lacks a Compose file. In that clone, `docker compose config --services` failed with “no configuration file provided”. The existing `Breeze-submission-f896d32.tar.gz` contains the earlier verified core application and Git history. The dashboard and additional example races exist in the working tree and postdate that archive. Native amd64 operation, cold-machine review time, total hours worked and CV submission were not independently verified.

### Continuous live flights

At the user's request, Codex replaced successful replay of the fixed opener with fresh races and varied flight times. Each race gets its own timer streams. The simulator advances after each acknowledgement and reuses the serialized event only for a retryable failure. The dashboard follows new flights by default and allows selection of a specific race.

The Docker test run passed lint, typechecking, build, 71 unit tests and 41 PostgreSQL HTTP tests. A real HTTP receiver accepted two consecutive races with distinct event identities. A receiver that withheld its first response received the same bytes on retry. The isolated simulator check observed a race grow from one to four finishers, then another race start. After simulator restart it found a fresh race and preserved the finished standings and reviewer result. The persistence smoke test passed. Chrome also showed the finisher count increasing on the running local dashboard.

### Ten-race limit

Codex capped each simulator process at ten completed flights. The sender pauses between flights and exits as soon as the final event of the tenth flight is acknowledged. The HTTP receiver test verified ten distinct race registrations, ten complete event batches, a normal return, and no wait after the last acknowledgement. The Docker suite passed 71 unit tests and 41 PostgreSQL HTTP tests. An isolated Compose check ran the production sender with pacing skipped, observed a successful exit and fetched ten four-finisher races from the dashboard after exit.

### Manual race walkthrough

Codex added a README curl example that registers a two-loft race, posts both arrivals and reads the standings. Codex ran the documented shell block twice against an isolated Compose API and PostgreSQL database. All six POSTs returned 204. Both GETs ranked Fern first at 1200.00 m/min and Ash second at 1000.00 m/min.

Codex revised the walkthrough into four standalone curl commands. Each command ran in a fresh shell against an isolated Compose project using its assigned port. The three POSTs returned 204. Reading the standings after each POST showed an empty field, then Ash alone, then Fern ahead of Ash.
