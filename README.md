# Breeze

Breeze calculates pigeon-race standings from recorded arrivals, even when timers reset or events arrive late or more than once. The NestJS API stores facts in PostgreSQL and computes each result from one database snapshot. A separate simulator generates ten races per run and sends their events through the public API. Both processes use the wire schemas in `packages/protocol`.

## Start from a fresh checkout

Use a running Docker Engine with the Compose plugin, or Docker Desktop. Run the commands from the repository root in a POSIX shell. The first build downloads images and dependencies. Docker supplies Node.js, pnpm and PostgreSQL.

```sh
docker compose up
```

Open the [race dashboard](http://127.0.0.1:3000/) to select a race and follow its standings. The page refreshes every five seconds. Registered and returned count pigeons in the selected race. Unresolved counts arrival records for registered rings whose timer segments still need consistent clock evidence. Loft reliability shows verified returns divided by entries across all stored races.

The dashboard defaults to **Follow latest**. It follows the newest simulated flight as arrivals come in and switches to the next flight when it starts. Choosing a specific race pins its standings. Select **Follow latest** to resume the feed. The [readiness endpoint](http://127.0.0.1:3000/health/ready) returns HTTP 200 with `{"status":"ready"}` after migrations and a live database check. Set `API_PORT` before startup if port 3000 is in use, and use that port in the URLs.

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
docker compose run --rm --no-deps simulator node apps/simulator/dist/load-examples.js
```

| Select a race | What to look for |
| --- | --- |
| [Photo finish](http://127.0.0.1:3000/?race=sim-photo-finish) | All three speeds display as 1000.00 m/min. Wren wins by five milliseconds. Ash and Fern tie exactly and rank in ring order. |
| [Clock dispute](http://127.0.0.1:3000/?race=sim-clock-dispute) | Conflicting checks remove Ash from the standings. Ivy’s later reset segment remains valid. Four birds are registered, two are ranked, one arrival is unresolved, and Wren has no arrival. |
| [Midnight flight](http://127.0.0.1:3000/?race=sim-midnight-flight) | The birds were released at 23:45 UTC. Lark returns an hour later and leads at 1500.00 m/min. Slate returns after 40 minutes and ranks second at 1250.00 m/min over a shorter distance. |

## Watch the simulator

```sh
docker compose logs --tail=5 -f simulator
```

Each flight registers four pigeons under a fresh `sim-live-…` race ID. Events arrive about three seconds apart. The first recorded finisher appears early, another timer reports a reset, and a delayed clock check resolves an earlier arrival. Flight times vary between races. A repeat visit is a new scan with its own sequence number. Times on the wire represent a simulated flight released 90 minutes before the generator starts that race.

Each run ends as soon as the API accepts the final event of race 10. There is a six-second pause between races. The API and dashboard keep serving the stored standings after the simulator exits. To start another ten-race run, use `docker compose up -d simulator`. For the raw standings, use `GET /races/{race_id}/results` with the ID from the simulator log. Previously recorded races remain selectable. A simulator restart starts a fresh race and preserves whatever facts were accepted for the interrupted flight.

Only a connection failure, timeout, HTTP 408, 429 or 5xx triggers a retry of the same serialized event. Retry delays double from 250 ms to a maximum of five seconds. Other rejections stop the sender and appear in its log. The example loader above remains available for explicitly replaying the fixed test fixtures.

Run `./scripts/check-simulator.sh` to observe a race progress to four finishers, the start of another race, and a fresh race after restart. The check also verifies that completed and reviewer standings survive the restart. It uses an isolated Compose project.

## Add a race manually with curl

Start Compose, then copy each command separately. The examples use port 3000. If you set `API_PORT`, use that port in each URL. Each successful POST returns HTTP 204 with an empty body.

**1. Register Club Sprint and its two pigeons**

```sh
curl -i -H 'Content-Type: application/json' -d '{"type":"race","race_id":"manual-club-sprint","release_at":"2026-06-01T09:00:00Z","entries":[{"ring":"Ash","loft_id":"North"},{"ring":"Fern","loft_id":"East"}],"distances_m":{"North":60000,"East":90000}}' http://127.0.0.1:3000/events
```

After registration, you can watch each arrival on the [Club Sprint dashboard](http://127.0.0.1:3000/?race=manual-club-sprint).

**2. Record Ash’s arrival at the North loft**

```sh
curl -i -H 'Content-Type: application/json' -d '{"type":"arrival","race_id":"manual-club-sprint","ring":"Ash","timer_id":"manual-sprint-north","seq":1,"clock":"2026-06-01T10:00:00Z"}' http://127.0.0.1:3000/events
```

**3. Record Fern’s arrival at the East loft**

```sh
curl -i -H 'Content-Type: application/json' -d '{"type":"arrival","race_id":"manual-club-sprint","ring":"Fern","timer_id":"manual-sprint-east","seq":1,"clock":"2026-06-01T10:15:00Z"}' http://127.0.0.1:3000/events
```

**4. Read the standings**

```sh
curl http://127.0.0.1:3000/races/manual-club-sprint/results
```

Fern finishes later but ranks first because she covered 90,000 m in 75 minutes. The final GET returns the standings in speed order.

```json
[{"ring":"Fern","speed_m_per_min":1200.00},{"ring":"Ash","speed_m_per_min":1000.00}]
```

You can rerun the example. Identical events return 204 and keep the same standings. Changing an arrival while reusing its timer ID and sequence returns 409. Malformed events return 400. See the [wire protocol](docs/protocol.md) for all five event shapes.

An arrival can also be posted before registration. The results endpoint returns 404 until the race is registered and returns `[]` for a registered race with no eligible arrivals. Each GET reads one PostgreSQL snapshot, so a later clock check can update the standings.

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
