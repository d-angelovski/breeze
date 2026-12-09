#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="breeze-simulator-$(date +%s)-$$"
export API_PORT=0

cleanup() {
  outcome=$?
  if [ "$outcome" -ne 0 ]; then docker compose logs --tail=30 simulator api >&2; fi
  docker compose down
}
trap cleanup EXIT

observe() {
  docker compose exec -T api node --input-type=module - "$@" <<'JS'
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
const [mode, saved] = process.argv.slice(2);
const base = "http://127.0.0.1:3000";
const signal = AbortSignal.timeout(90000);
const reviewer = "reviewer-simulator-check";
async function get(path) {
  const response = await fetch(base + path, { signal });
  assert.equal(response.status, 200, path);
  return response.json();
}
if (mode === "progress") {
  for (const event of [
    {type:"race",race_id:reviewer,release_at:"2026-06-01T09:00:00Z",entries:[{ring:"A",loft_id:"L"}],distances_m:{L:60000}},
    {type:"arrival",timer_id:reviewer,seq:1,race_id:reviewer,ring:"A",clock:"2026-06-01T10:00:00Z"},
  ]) {
    const response = await fetch(base + "/events", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(event), signal });
    assert.equal(response.status, 204);
  }
}
const before = saved ? JSON.parse(saved) : undefined;
let watching;
let firstResult;
let finished;
for (;;) {
  const { races } = await get("/dashboard/data");
  const live = races.filter(r => r.id.startsWith("sim-live-"));
  if (before) {
    const fresh = live.find(r => !before.ids.includes(r.id) && r.standings.length > 0);
    if (fresh) {
      assert.deepEqual(await get("/races/" + before.finished.id + "/results"), before.finished.results);
      console.log("Restart produced " + fresh.id + " and preserved the completed standings.");
      break;
    }
  } else {
    const partial = live.find(r => r.standings.length > 0 && r.standings.length < r.registered);
    if (!watching && partial) {
      watching = partial.id;
      firstResult = partial.standings.length;
    }
    const race = live.find(r => r.id === watching);
    if (!finished && race?.standings.length === 4) {
      assert.equal(race.unresolved, 0);
      const results = await get("/races/" + race.id + "/results");
      assert.deepEqual(results, race.standings.map(r => ({ ring:r.ring, speed_m_per_min:Number(r.speed) })));
      finished = { id:race.id, results };
      console.error(race.id + " progressed from " + firstResult + " to four finishers.");
    }
    if (finished && partial && partial.id !== watching) {
      console.log(JSON.stringify({finished, ids:live.map(r => r.id)}));
      break;
    }
  }
  await pause(400, undefined, {signal});
}
assert.deepEqual(await get("/races/" + reviewer + "/results"), [{ring:"A",speed_m_per_min:1000}]);
JS
}

docker compose up --build -d --wait --wait-timeout 90
before=$(observe progress)
docker compose restart simulator
observe restart "$before"
