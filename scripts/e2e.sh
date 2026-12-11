#!/usr/bin/env bash
# Runs the end-to-end tests (Playwright) on this checkout's code:
#
#   scripts/e2e.sh                             every test
#   scripts/e2e.sh --reset-db                  every test, on an empty database
#   scripts/e2e.sh --project=mock -g ladder    Playwright's own arguments
#
# Each step is one that a run by hand can miss (docs/agents/local-stack.md).
set -euo pipefail
cd "$(dirname "$0")/.."

compose() { docker compose --profile e2e "$@"; }

reset_db=false
playwright_args=()
for arg in "$@"; do
  if [ "$arg" = --reset-db ]; then
    reset_db=true
  else
    playwright_args+=("$arg")
  fi
done

# The two webs are one image. Pruned in between: Docker's disk is small, and a prune keeps the images' own layers.
for images in api "web-e2e web-mock" mock-api; do
  # shellcheck disable=SC2086 # two names, two arguments
  compose build $images
  docker builder prune --force >/dev/null
done

if "$reset_db"; then
  # The API recreates the database as it starts.
  compose stop api
  compose up --detach --wait postgres
  compose exec -T postgres psql -U tennis -d postgres -c 'DROP DATABASE IF EXISTS tennis WITH (FORCE)'
fi

# It keeps state between runs, and the leftovers look like failures.
compose rm --stop --force mock-api

compose up --detach --wait web-e2e web-mock
# The expansion is for macOS's bash 3.2, where `set -u` refuses an empty array.
compose run --rm e2e npx playwright test ${playwright_args[@]+"${playwright_args[@]}"}
