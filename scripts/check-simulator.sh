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

wait_for_pass() {
  pass=$1
  started=$(docker inspect --format '{{.State.StartedAt}}' "$(docker compose ps -q simulator)")
  attempt=0
  while [ "$attempt" -lt 45 ]; do
    if docker compose logs --no-color --no-log-prefix --since "$started" simulator |
      grep -Fxq "sim-june-opener pass $pass: 10 POSTs accepted"; then
      echo "Observed simulator pass $pass after start at $started"
      return
    fi
    attempt=$((attempt + 1))
    sleep 1
  done
  echo "Timed out waiting for simulator pass $pass" >&2
  return 1
}

standings() {
  docker compose exec -T api node --input-type=module - "$1" <<'JS'
import assert from "node:assert/strict";
const api = "http://127.0.0.1:3000";
const reviewer = "reviewer-simulator-check";
async function post(event) {
  const response = await fetch(api + "/events", {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(event), signal:AbortSignal.timeout(5000)});
  assert.equal(response.status,204);
}
async function results(id) {
  const response = await fetch(api + "/races/" + id + "/results", {signal:AbortSignal.timeout(5000)});
  assert.equal(response.status,200);
  return response.json();
}
if (process.argv[2] === "seed") {
  await post({type:"race",race_id:reviewer, release_at:"2026-06-01T09:00:00Z",entries:[{ring:"reviewer-A",loft_id:"reviewer-loft"}],distances_m:{"reviewer-loft":60000}});
  await post({type:"arrival",timer_id:"reviewer-timer",seq:3,race_id:reviewer,ring:"reviewer-A",clock:"2026-06-01T10:00:00Z"});
}
assert.deepEqual(await results(reviewer), [{ring:"reviewer-A",speed_m_per_min:1000}]);
assert.deepEqual(await results("sim-june-opener"), [{ring:"sim-ash",speed_m_per_min:1333.33}, {ring:"sim-fern",speed_m_per_min:1200}]);
JS
}

check_counts() {
  counts=$(docker compose exec -T db psql -XAt -v ON_ERROR_STOP=1 -U breeze -d breeze -c "
    SELECT (SELECT count(*) FROM races), (SELECT count(*) FROM timer_events), (SELECT count(*) FROM ring_replacements)")
  # One race and seven distinct timer facts from the simulator, plus the reviewer fixture.
  if [ "$counts" != '2|8|1' ]; then echo "Unexpected fact counts: $counts" >&2; return 1; fi
}

docker compose up --build -d --wait --wait-timeout 90
wait_for_pass 1
standings seed
wait_for_pass 2
standings check
check_counts
docker compose restart simulator
wait_for_pass 1
standings check
check_counts
echo "Continuous delivery, restart replay, row counts and reviewer standings passed."
