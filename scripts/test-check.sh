#!/usr/bin/env bash
# Tests scripts/check.sh in a throwaway repository, with a stub for Docker that records each call. CI runs it as
# `scripts/check.sh script-tests`.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
repo="$tmp/repo"
mkdir -p "$repo/scripts" "$repo/.github" "$repo/web" "$tmp/bin"
cp scripts/check.sh "$repo/scripts/"
cp -r .github/workflows "$repo/.github/"
printf '#!/bin/sh\n' >"$repo/scripts/check-pins.sh"
chmod +x "$repo/scripts/"*.sh
cat >"$tmp/bin/docker" <<'STUB'
#!/usr/bin/env bash
echo "$*" >>"$LOG"
[[ -z ${FAIL_ON:-} || $* != *"$FAIL_ON"* ]]
STUB
chmod +x "$tmp/bin/docker"
export PATH="$tmp/bin:$PATH" LOG="$tmp/log"
unset SANDBOX_NAME SANDBOX_VM_ID

cd "$repo"
git init -q
git add .
git -c user.name=test -c user.email=test@example.org commit -qm base
git update-ref refs/remotes/origin/main HEAD

# expect STATUS ARGS...: runs the script, keeping what it printed in $out and the Docker calls in $LOG.
expect() {
  local expected=$1 status=0
  shift
  : >"$LOG"
  out=$(scripts/check.sh "$@" 2>&1) || status=$?
  [[ $status == "$expected" ]] || fail "exited $status, not $expected"
}
says() { grep -qE -- "$1" <<<"$out" || fail "didn't say: $1"; }
fail() {
  printf '%s\nscripts/check.sh: %s\n' "${out:-}" "$1" >&2
  exit 1
}

# Nothing changed: every check is skipped, with its reason, and Docker is never called.
expect 0
says '^skipped  web-lint: nothing it checks has changed'
says '^not run  .*e2e.*--full'
[[ ! -s $LOG ]] || fail "called Docker with nothing changed"

# The same of the slower checks. One that ran would have lost its paths: a variable renamed in its workflow.
expect 0 --full
says '^skipped  storybook: nothing it checks has changed'
says '^skipped  e2e: nothing it checks has changed'
[[ ! -s $LOG ]] || fail "called Docker in a full run with nothing changed"

# A new file under web/ runs the web's quick checks, not the API's, and no tests.
touch web/new.ts
expect 0
says '^passed   web-lint'
says '^passed   web-types'
says '^skipped  api-format: '
if grep -qE 'playwright|dotnet test| build' "$LOG"; then fail "a quick run built or tested"; fi

# A failure is named, exits 1, and doesn't stop the checks after it.
FAIL_ON="npm run lint" expect 1
says '^FAILED   web-lint'
says '^passed   web-types'

# A named check runs whatever has changed. An unknown one is refused before anything runs.
expect 0 api-format
says '^passed   api-format'
expect 2 api-format web-lnt
says "No check called 'web-lnt'"
[[ ! -s $LOG ]] || fail "ran a check beside an unknown one"

# Without origin/main nothing counts as unchanged.
git update-ref -d refs/remotes/origin/main
expect 0
says '^passed   api-format'

echo "scripts/check.sh: all passed"
