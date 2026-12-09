# Breeze

Breeze calculates pigeon-race standings from recorded arrivals, even when timers reset or events arrive late or more than once. The NestJS API stores facts in PostgreSQL and computes each result from one database snapshot. A separate simulator continuously sends a reproducible race through the public API. Both processes use the wire schemas in `packages/protocol`.

## Start from a fresh checkout

Use a running Docker Engine with the Compose plugin, or Docker Desktop. Run the commands from the repository root in a POSIX shell. The first build downloads images and dependencies. Docker supplies Node.js, pnpm and PostgreSQL.

```sh
docker compose up
```

Open the [race dashboard](http://127.0.0.1:3000/) to select a race and follow its standings. The page refreshes every five seconds. Registered and returned count pigeons in the selected race. Unresolved counts arrival records for registered rings whose timer segments still need consistent clock evidence. Loft reliability shows verified returns divided by entries across all stored races.

When the simulator logs `pass 1: 10 POSTs accepted`, open the [standings JSON](http://127.0.0.1:3000/races/sim-june-opener/results). Expect `sim-ash` at 1333.33 m/min followed by `sim-fern` at 1200.00. The [readiness endpoint](http://127.0.0.1:3000/health/ready) returns HTTP 200 with `{"status":"ready"}` after migrations and a live database check. Set `API_PORT` before startup if port 3000 is in use, and use that port in the URLs.

For background operation, use `docker compose up -d --wait`. Stop with `docker compose down`. PostgreSQL stores the race facts in the project's `postgres-data` named volume. Starting Compose from the same project reopens that volume.

## Verify with Docker alone

```sh
./scripts/verify.sh
./scripts/test-e2e.sh --all
```

The smoke check starts an isolated three-service project on a free port, waits for the simulator standings, then posts a reviewer race with duplicate and reversed arrivals. It prints the full result before shutdown and after recreating PostgreSQL and the API. The simulator stays stopped during that first GET. The readiness waits allow 90 seconds each and the simulator standings wait allows 30 seconds. The script removes its containers and prints the retained verification volume.

The second command runs lint, strict typechecking, the workspace build, unit tests and Supertest HTTP tests against a fresh PostgreSQL database inside Docker. To run only the PostgreSQL HTTP suite, use `./scripts/test-e2e.sh`. Both checks can run alongside the regular application.

In the clean-clone check, the three services started and produced the expected simulator standings on native Linux arm64 and emulated Linux amd64 under Docker Desktop. The full test suite and the named-volume restart check ran on arm64. See the [verification log](docs/ai-workflow.md).

`./scripts/check-storage.sh` starts an isolated project on a dynamically assigned port. It checks the fact tables, timer primary key and arrival index, inserts a marker, and restarts the API. It then verifies readiness, the marker and migration history. The script runs `docker compose down` for its project and prints the retained volume name. Use `docker compose down` to stop the regular stack and preserve its data.

## Example races in the dashboard

With Compose running, load the three fixtures used by the standings tests. The loader posts stable event identities through the API and can be rerun. The races persist in the PostgreSQL volume and contribute to the dashboard’s loft return rates.

```sh
docker compose exec -T simulator node apps/simulator/dist/load-examples.js
```

| Select a race | What to look for |
| --- | --- |
| [Photo finish](http://127.0.0.1:3000/?race=sim-photo-finish) | All three speeds display as 1000.00 m/min. Wren wins by five milliseconds. Ash and Fern tie exactly and rank in ring order. |
| [Clock dispute](http://127.0.0.1:3000/?race=sim-clock-dispute) | Conflicting checks remove Ash from the standings. Ivy’s later reset segment remains valid. Four birds are registered, two are ranked, one arrival is unresolved, and Wren has no arrival. |
| [Midnight flight](http://127.0.0.1:3000/?race=sim-midnight-flight) | The birds were released at 23:45 UTC. Lark returns an hour later and leads at 1500.00 m/min. Slate returns after 40 minutes and ranks second at 1250.00 m/min over a shorter distance. |

## Watch the simulator

```sh
docker compose logs --tail=5 simulator
curl -fsS http://127.0.0.1:3000/races/sim-june-opener/results
```

Each pass sends ten POSTs, spaced 150 ms apart, then waits five seconds before replaying. Two timers record arrivals for different lofts. The delivery includes a pre-release scan, a repeat visit, an unregistered bird, a duplicate and a late clock check. Once the check arrives, `sim-ash` ranks first at 1333.33 m/min and `sim-fern` second at 1200.00 m/min. Restarting the simulator reuses the same `sim-` identifiers, sequence numbers and bodies.

The simulator waits for API readiness and retries network failures, timeouts, HTTP 429 and 5xx using the same serialized body. Retry delays double from 250 ms to a maximum of five seconds. A permanent rejection stops the process and logs the event type and HTTP status.

Run `./scripts/check-simulator.sh` to verify continuous delivery, stored fact counts, and simulator and reviewer standings across a simulator restart. It uses a separate Compose project and leaves its named test volume after shutdown.

## Ingest an event with curl

```sh
curl -i http://127.0.0.1:3000/events \
  -H 'Content-Type: application/json' \
  -d '{"type":"arrival","timer_id":"loft-timer","seq":7,"race_id":"demo","ring":"A","clock":"2026-06-01T10:00:00Z"}'
```

A committed event or identical retry returns 204 with an empty body. The example works before race registration. Changing the ring while reusing the same timer and sequence returns 409 and preserves the first arrival. Invalid events return 400. See the [wire protocol](docs/protocol.md) for all five event shapes.

## Read race standings

After posting the arrival above, register its race and request the results:

```sh
curl -fsS http://127.0.0.1:3000/events \
  -H 'Content-Type: application/json' \
  -d '{"type":"race","race_id":"demo","release_at":"2026-06-01T09:00:00Z","entries":[{"ring":"A","loft_id":"L1"}],"distances_m":{"L1":60000}}'
curl -fsS http://127.0.0.1:3000/races/demo/results
```

The response is `[{"ring":"A","speed_m_per_min":1000.00}]`. An unknown race returns 404. A registered race with no eligible arrivals returns 200 with `[]`. Each GET reads the race, candidate arrivals and timer clock evidence in one PostgreSQL statement, so a later GET can reflect a newly committed clock check.

## Workspace checks

Use Node.js 24.22.1 (also pinned in `.nvmrc`) and pnpm 10.34.7. With that version of Node installed, `corepack enable pnpm` makes the package manager pinned in `package.json` available. From the repository root, run:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm build
pnpm test
```

The build emits JavaScript into each package’s `dist/` directory. Jest covers event validation, retries, simulator-to-API serialization, and timer clock reconstruction. The clock fixtures include late resets, conflicting checks, and sub-millisecond offsets. Run `pnpm test:e2e`, or `./scripts/test-e2e.sh` with Docker alone, for the Supertest ingestion and standings suites. Each run creates an isolated Compose project backed by temporary PostgreSQL storage and removes its containers afterward. See the [implementation epic](docs/implementation-epic.md) for their acceptance checks.
