#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="breeze-storage-$(date +%s)-$$"
export API_PORT=0
volume="${COMPOSE_PROJECT_NAME}_postgres-data"

if docker volume inspect "$volume" >/dev/null 2>&1; then
  echo "Expected a new volume, but $volume already exists." >&2
  exit 1
fi

cleanup() {
  outcome=$?
  if [ "$outcome" -ne 0 ]; then docker compose logs --tail=40 api db >&2; fi
  docker compose down
  echo "Verification volume: $volume"
}
trap cleanup EXIT

sql() {
  docker compose exec -T db psql -XAt -v ON_ERROR_STOP=1 -U breeze -d breeze "$@"
}

ready() {
  docker compose up -d --wait --wait-timeout 90 db api
  docker compose exec -T api node -e '
    const assert = require("node:assert/strict");
    (async () => {
      const response = await fetch("http://127.0.0.1:3000/health/ready");
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { status: "ready" });
    })().catch(error => { console.error(error); process.exitCode = 1; });
  '
}

docker compose up --build -d db api
ready
sql <<'SQL'
DO $$
BEGIN
  ASSERT to_regclass('public.races') IS NOT NULL, 'missing races';
  ASSERT to_regclass('public.timer_events') IS NOT NULL, 'missing timer_events';
  ASSERT to_regclass('public.ring_replacements') IS NOT NULL, 'missing ring_replacements';
  ASSERT EXISTS (
    SELECT FROM pg_constraint WHERE conrelid = 'timer_events'::regclass
      AND contype = 'p' AND pg_get_constraintdef(oid) = 'PRIMARY KEY (timer_id, seq)'
  ), 'timer primary key mismatch';
  ASSERT EXISTS (
    SELECT FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'timer_events'
      AND indexdef LIKE '%(race_id) WHERE (type = ''arrival''::text)'
  ), 'missing race lookup index for arrivals';
END
$$;
INSERT INTO ring_replacements (old_ring, new_ring) VALUES ('storage-check-A', 'storage-check-B');
SQL

migration=$(sql -c "SELECT id, timestamp, name FROM migrations ORDER BY id")
test -n "$migration"
docker compose restart api
ready
test "$(sql -c "SELECT id, timestamp, name FROM migrations ORDER BY id")" = "$migration"
test "$(sql -c "SELECT count(*) FROM ring_replacements WHERE old_ring = 'storage-check-A' AND new_ring = 'storage-check-B'")" = 1
echo "Schema, HTTP readiness and API restart passed. Applied migrations: $migration"
