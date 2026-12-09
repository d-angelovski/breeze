#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="breeze-verify-$(date +%s)-$$"
export API_PORT=0
volume="${COMPOSE_PROJECT_NAME}_postgres-data"

if docker volume inspect "$volume" >/dev/null 2>&1; then
  echo "Expected a fresh verification volume, but $volume already exists." >&2
  exit 1
fi

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then docker compose logs --tail=30 >&2; fi
  docker compose down
  echo "Retained verification volume: $volume"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

# This function only reads. Use it on both sides of the full shutdown.
reviewer_standings() {
  docker compose exec -T api node --input-type=module - <<'JS'
import assert from "node:assert/strict";
const response = await fetch("http://127.0.0.1:3000/races/reviewer-smoke/results", {
  signal: AbortSignal.timeout(5000),
});
assert.equal(response.status, 200, "GET reviewer standings");
const standings = await response.json();
assert.deepEqual(standings, [
  { ring: "B", speed_m_per_min: 1200 },
  { ring: "A", speed_m_per_min: 1000 },
]);
console.log(JSON.stringify(standings));
JS
}

docker compose up --build -d --wait --wait-timeout 90
docker compose exec -T api node --input-type=module - <<'JS'
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
const base = "http://127.0.0.1:3000";
const signal = AbortSignal.timeout(30000);
for (;;) {
  const response = await fetch(base + "/dashboard/data", { signal });
  assert.equal(response.status, 200, "GET dashboard");
  const { races } = await response.json();
  const live = races.find(r => r.id.startsWith("sim-live-") && r.standings.length);
  if (live) {
    assert.equal(live.registered, 4);
    const result = await fetch(base + "/races/" + live.id + "/results", { signal });
    assert.equal(result.status, 200);
    assert.ok((await result.json()).some(r => r.ring === "sim-fern" && r.speed_m_per_min > 0));
    break;
  }
  await pause(250, undefined, { signal });
}

const race_id = "reviewer-smoke";
const first = { type: "arrival", race_id, timer_id: "reviewer-timer", seq: 1, ring: "A", clock: "2026-06-01T10:00:00Z" };
const second = { ...first, seq: 2, ring: "B", clock: "2026-06-01T10:15:00Z" };
const race = { type: "race", race_id, release_at: "2026-06-01T09:00:00Z",
  entries: [{ ring: "A", loft_id: "L1" }, { ring: "B", loft_id: "L2" }],
  distances_m: { L1: 60000, L2: 90000 } };
for (const event of [second, first, first, race]) {
  const response = await fetch(base + "/events", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(event), signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 204, "POST " + event.type);
}
JS
before=$(reviewer_standings)
echo "Before shutdown: $before"
docker compose down
# Keep the simulator stopped until the first GET, so even its own facts cannot be replayed.
docker compose up -d --wait --wait-timeout 90 db api
after=$(reviewer_standings)
echo "First GET after startup: $after"
if [ "$before" != "$after" ]; then
  echo "Reviewer standings changed across shutdown." >&2
  exit 1
fi
echo "Simulator delivery, duplicate and reordered events, and named-volume persistence passed."
