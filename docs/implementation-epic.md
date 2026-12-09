# Implementation epic

Deliver a local club application that accepts timer events in any delivery order and returns the correct race standings. Work through the tasks in order. The four hours include planning, implementation and verification. Stop at the deadline and record unfinished tasks and failed checks in the root README. Use the [delivery plan](implementation-plan.md) for time allocations and the [acceptance fixtures](testing.md) for test data.

### 1. Scaffold the workspace

Establish Git history and create the API, simulator and shared protocol workspaces. Pin Node and pnpm versions, commit the lockfile when authorized, and configure strict TypeScript, linting, Jest and the root build commands.

**Acceptance check.** In a fresh checkout, `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck` and `pnpm build` succeed. Both apps can import the shared package through its workspace name.

### 2. Define the five event schemas

Implement the shared Zod union and canonical comparison of IDs, timestamps, race entries and distance maps. Use the same wire schemas in the API and simulator. Follow the [protocol](protocol.md) and [decision D09](decisions.md).

**Acceptance check.** Unit tests parse one example per event type, accept signed safe integer sequences, and reject malformed UTC, duplicate entry rings and missing registered-loft distances. Reordered race entries, additive fields and equivalent UTC spellings compare equal. The instants ending in `.0005Z` and `.0006Z` compare unequal.

### 3. Start the API with migrated PostgreSQL storage

Configure Nest and TypeORM, create the three fact tables and their constraints, and wire the API and database into Compose with a named volume. Use the [storage design](architecture.md).

**Acceptance check.** Start `docker compose up --build -d db api` in an isolated Compose project with an empty volume. The API becomes ready after the migrations create all three tables. Inspect the database for the composite timer primary key and arrival lookup index. Restart the API against that volume and verify readiness again with `synchronize: false`.

### 4. Deliver durable event ingestion

Wire the validation pipe and transactional insert/compare logic to `POST /events`. Accept arrivals before registration, clock checks before their resets, and ring replacements before either ring appears in a race.

**Acceptance check.** Supertest against PostgreSQL receives 204 for each valid event and its replay. Concurrent identical requests leave one row per identity. A conflicting race or reused timer/sequence with a different type returns 409 and preserves the original row. Malformed input returns 400 with no insert. A failed database write produces a non-2xx response.

### 5. Reconstruct each timer’s clock

Implement the pure sequence-ordered clock resolver. Partition each timer at its resets and apply a consistent check offset to arrivals on either side of the check in that segment.

**Acceptance check.** The signed-sequence fixture resolves the arrival to 09:45 UTC even in reverse delivery order. The unit suite also demonstrates the initial zero offset, unresolved post-reset arrivals, equal and contradictory checks, and isolation across two resets and two timers. Adding a late reset invalidates the previous correction until its own segment has a check.

### 6. Calculate and serve race standings

Implement the pure ranking function, then expose it through `GET /races/:race_id/results`. Read one consistent snapshot. Scope arrivals to this race and its exact entry rings, and load clock context for the participating timers. Use the earliest corrected arrival strictly after release and the registered loft’s distance.

**Acceptance check.** The basic fixture returns exactly `[{"ring":"B","speed_m_per_min":1200},{"ring":"A","speed_m_per_min":1000}]`. A missing race returns 404 and a registered race with no eligible arrivals returns 200 with `[]`. Tests cover raw-speed ordering before rounding, exact ties, and the sub-millisecond fixture’s speed of 600000. The same timer and ring in R1 and R2 score 1000 and 2000 respectively. A late replacement preserves each race’s registered ring.

### 7. Run the continuous simulator

Generate a reproducible scenario with stable `sim-` identifiers and assign sequences before shuffling delivery. Send it through the public endpoint. Include repeat visits, an unregistered ring, duplicates and a delayed clock check. Retry transient failures with bounded backoff.

**Acceptance check.** With all three services running, observe successful POSTs after the first scenario completes. In a retry test, a 503 followed by a 204 sends the identical body twice. Restart the simulator and verify replay of the same scenario preserves its standings and the result of a separate reviewer race.

### 8. Prove order independence through HTTP

Exercise the full [acceptance fixture set](testing.md) through the appropriate unit and PostgreSQL-backed tests. Include an intermediate GET before and after the delayed check to verify that late evidence changes a live result.

**Acceptance check.** `pnpm test` and `pnpm test:e2e` pass. For the fixed scenario with all five event types and duplicates, the original order, reverse order and at least 20 seeded shuffles each produce the complete hand-calculated array on isolated state. In the delayed-check fixture, A goes from unresolved to 1333.33 on the next GET.

### 9. Verify persistence and the reviewer’s startup path

Write the root README and `scripts/verify.sh`. Include Docker-only commands for startup, tests and a bounded smoke check. Exercise the documented path from a clean clone, with a separate Compose project and volume for restart verification.

**Acceptance check.** Plain `docker compose up` starts the API, database and active simulator. The documented test commands and `./scripts/verify.sh` pass using Docker as the only installed development tool. Save a nonempty reviewer result, run `docker compose down` and `docker compose up -d` in the same project, then GET it again **before reposting any facts**. The full array must match. Exercise startup on amd64 and arm64 and record the outcome for each. Mark an unavailable platform as unverified.

### 10. Close the required delivery

Fix failures, rerun the affected checks on the final revision, and record the commands, architecture decisions, AI contribution and remaining gaps. Preserve the original commit history and prepare the repository link or archive with `.git` for submission alongside the CV.

**Acceptance check.** A reviewer can follow the root README from a clean clone to a result and a test run within the assignment’s 30-minute review window. Each reported pass has an executed command or observed result in the README or [AI workflow log](ai-workflow.md). At the four-hour cutoff, list every outstanding required check with its observed status.

### 11. Optional, only with verified core delivery and time remaining

Add observed season return rate if there is time to implement, test and reverify the final revision. Use distinct entered and returned races, expose the sample size, and flag ambiguous ring histories.

**Acceptance check.** Given two entered races, one valid return and a late replacement connecting their rings, the unambiguous bird reports one return from two entries (50%). Ambiguous components remain separate and flagged. The required race-result fixtures and clean-clone checks still pass on the final revision.
