#!/usr/bin/env bash
# Runs the end-to-end tests (Playwright) on this checkout's code:
#
#   scripts/e2e.sh                             every test, on an empty database
#   scripts/e2e.sh --keep-db                   on the database as it is
#   scripts/e2e.sh --project=mock -g ladder    Playwright's own arguments
#
# The `tennis` database is the dev stack's too, and only grows from run to run: tests time out once it holds a few
# hundred Users. So a run empties it first, as CI's start empty, unless told to keep it. Only the `real` project reads
# it, so a run picked with just --project=mock or --project=logic leaves it as it is.
#
# Each step is one that a run by hand can miss (docs/agents/local-stack.md).
set -euo pipefail
cd "$(dirname "$0")/.."

compose() { docker compose --profile e2e "$@"; }

reset_db=true
picks_one_without_db=false
may_pick_real=false
playwright_args=()
for arg in "$@"; do
  case "$arg" in
    --keep-db)
      reset_db=false
      continue
      ;;
    --project=mock | --project=logic) picks_one_without_db=true ;;
    # Playwright also takes `--project a b`, any letter case and wildcards. Each of those may pick `real`, so only
    # the two exact words above are read as leaving it out.
    --project | --project=*) may_pick_real=true ;;
  esac
  playwright_args+=("$arg")
done
if "$picks_one_without_db" && ! "$may_pick_real"; then
  reset_db=false
fi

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

compose up --detach --wait web-e2e web-mock
# The expansion is for macOS's bash 3.2, where `set -u` refuses an empty array.
compose run --rm e2e npx playwright test ${playwright_args[@]+"${playwright_args[@]}"}
