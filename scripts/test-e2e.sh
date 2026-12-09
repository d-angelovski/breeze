#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="breeze-e2e-$(date +%s)-$$"
compose() {
  docker compose -f compose.yaml -f compose.e2e.yaml "$@"
}
trap 'compose down' EXIT
case "$#:${1:-}" in
  0:) compose run --build --rm tests ;;
  1:--all)
    compose run --build --rm tests sh -ec '
      pnpm lint
      pnpm typecheck
      pnpm test
      pnpm exec jest --selectProjects e2e --runInBand
    '
    ;;
  *) echo "Usage: $0 [--all]" >&2; exit 2 ;;
esac
