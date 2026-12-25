#!/usr/bin/env bash
# Runs CI's checks on this checkout, each in its compose service:
#
#   scripts/check.sh                       the quick ones: no tests, no image builds
#   scripts/check.sh --full                every one that can run outside GitHub
#   scripts/check.sh --full --all          and none skipped because its files haven't changed
#   scripts/check.sh web-lint api-format   just these, changed files or not
#   scripts/check.sh --list                their names
#
# Quick and full runs skip a check when nothing its workflow watches has changed since origin/main, uncommitted
# files included. A failure doesn't stop the rest: the summary names it, and the script exits 1.
#
# A full run empties the local `tennis` database, dev data included (scripts/e2e.sh), and replaces a running dev
# API with the production image.
#
# CI runs most of these by name. The rest (api-tests, storybook, web-settings, e2e) its workflows run as steps of
# their own, to keep coverage, reports and snapshots. Only GitHub runs CodeQL, Chromatic, the reviews and deploys.
set -euo pipefail
cd "$(dirname "$0")/.."

quick_checks="web-lint web-types api-format pins script-tests terraform-format"
full_checks="$quick_checks api-tests api-client api-image web-image storybook web-settings e2e terraform-validate"

dev_web() { docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm -T --no-deps web sh -c "$1"; }
storybook() { docker compose --profile storybook run --rm -T --no-deps storybook "$@"; }
# Compose names an image after its project, which a worktree's .env sets, so the name is asked for.
scan_image() { scripts/scan-image.sh "$(docker compose config --images | grep -- "-$1\$")"; }

# Bash ignores `set -e` in a function whose result is tested, as these are: join a check's commands with &&.
run_check() {
  case "$1" in
    web-lint)
      dev_web "npm ci --no-audit --no-fund --loglevel=error &&
        npm run lint && npm run dead-code && npm run format:check"
      ;;
    # The app, the stories, and the specs with their API client (#291): Playwright and Storybook check no types.
    web-types)
      docker compose --profile e2e run --rm -T --no-deps e2e sh -c "npx next typegen && npx tsc --noEmit"
      ;;
    api-format) docker compose run --rm -T --no-deps api-tests dotnet format --verify-no-changes ;;
    pins) scripts/check-pins.sh ;;
    # The scripts' own tests, with Docker stubbed.
    script-tests)
      docker compose run --rm -T --no-deps -v "$PWD:/project:ro" -w /project api-tests \
        sh -c "bash scripts/test-e2e-reset.sh && bash scripts/test-check.sh"
      ;;
    terraform-format) docker compose -f infra/compose.yml run --rm -T fmt fmt -check -recursive -diff ;;
    api-tests) docker compose run --rm -T api-tests ;;
    # Compared with a copy, so an outdated client fails without being rewritten.
    api-client)
      docker compose up --detach --build --wait api &&
        dev_web "npm ci --no-audit --no-fund --loglevel=error &&
          npx openapi-typescript http://api:8080/openapi/v1.json -o /tmp/schema.d.ts &&
          diff -u src/lib/api/schema.d.ts /tmp/schema.d.ts"
      ;;
    api-image) docker compose build api && scan_image api ;;
    # The mock API isn't in this image's build context. "mock-session." is in its handlers (SESSION_PREFIX) and
    # "[MSW]" in MSW itself.
    web-image)
      docker compose build web &&
        docker compose run --rm -T --no-deps web sh -c '
          test ! -e node_modules/msw && test ! -e node_modules/openapi-msw && test ! -e mock-api \
            || { echo "Mock code shipped in the production image"; exit 1; }
          ! grep -rqs -e "\[MSW\]" -e "mock-session\." -e MOCK_API .next server.js \
            || { echo "Mock code bundled into the production build"; exit 1; }' &&
        scan_image web
      ;;
    storybook) storybook npm run build-storybook && storybook npm run test-storybook -- --trace off ;;
    web-settings) docker compose --profile e2e build web-e2e && scripts/check-web-settings.sh ;;
    e2e) scripts/e2e.sh --trace off ;;
    terraform-validate)
      docker compose -f infra/compose.yml run --rm -T infra sh -c "
        terraform init -backend=false -input=false -lockfile=readonly && terraform validate"
      ;;
  esac
}

# The paths a check's workflow watches, read from the workflow so there's one list.
watched_paths() {
  local workflow variable=PATTERN
  case "$1" in
    storybook) workflow=web variable=PICTURES_PATTERN ;;
    web-* | e2e) workflow=web ;;
    api-*) workflow=api ;;
    *) workflow=infra ;;
  esac
  sed -n "s/^ *$variable: '\(.*\)'\$/\1/p" ".github/workflows/$workflow.yml"
}

skip_reason() {
  if ! "$everything" && ! grep -qE "$(watched_paths "$1")" <<<"$changed"; then
    echo "nothing it checks has changed since origin/main"
  elif [[ $1 == terraform-validate && -n ${SANDBOX_NAME:-}${SANDBOX_VM_ID:-} ]]; then
    echo "the sandbox can't build the infra image or reach the Terraform registry, so CI runs it"
  fi
}

full=false everything=false named=""
for arg in "$@"; do
  case "$arg" in
    --full) full=true ;;
    --all) everything=true ;;
    --list)
      echo "Quick: $quick_checks"
      echo "Full, as well: ${full_checks#"$quick_checks "}"
      exit 0
      ;;
    *)
      if [[ $arg == *" "* || " $full_checks " != *" $arg "* ]]; then
        echo "No check called '$arg'. scripts/check.sh --list names them." >&2
        exit 2
      fi
      named="$named $arg"
      ;;
  esac
done

if [[ -n $named ]]; then
  checks=$named
elif "$full"; then
  checks=$full_checks
else
  checks=$quick_checks
fi

changed=""
if [[ -z $named ]] && ! "$everything"; then
  if base=$(git merge-base origin/main HEAD 2>/dev/null); then
    changed=$(git diff --name-only "$base" && git ls-files --others --exclude-standard)
  else
    echo "No origin/main to compare with, so nothing is skipped as unchanged."
    everything=true
  fi
fi

summary="" failed=false
for check in $checks; do
  reason=""
  if [[ -z $named ]]; then reason=$(skip_reason "$check"); fi
  if [[ -n $reason ]]; then
    summary+="skipped  $check: $reason"$'\n'
    continue
  fi
  echo "=== $check"
  started=$SECONDS
  if run_check "$check"; then
    summary+="passed   $check ($((SECONDS - started))s)"$'\n'
  else
    summary+="FAILED   $check (again on its own: scripts/check.sh $check)"$'\n'
    failed=true
  fi
done

if [[ -z $named ]] && ! "$full"; then
  summary+="not run  ${full_checks#"$quick_checks "}: --full runs them"$'\n'
fi
printf '\n%s' "$summary"
if "$failed"; then exit 1; fi
