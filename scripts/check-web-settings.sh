#!/usr/bin/env bash
# Checks that the built web image refuses to start without the settings it needs (web/src/instrumentation.ts): it
# exits 1 and names the setting. Nothing else would notice the check gone: every other test runs with both set.
# Needs the web-e2e image built (docker compose --profile e2e build web-e2e).
set -euo pipefail
cd "$(dirname "$0")/.."

# Starts the web with one setting replaced, and fails unless it exits 1 naming that setting.
refuses() {
  local name=$1 value=$2 log status=0
  # A server that starts would run for good: a minute is far longer than it takes to refuse.
  log=$(timeout 60 docker compose --profile e2e run --rm --no-deps -T -e "$name=$value" web-e2e 2>&1) || status=$?
  if [ "$status" -ne 1 ] || ! grep -q "Set $name to a full web address" <<<"$log"; then
    echo "With $name='$value' the web server should exit 1 naming $name. It exited $status, saying:" >&2
    echo "$log" >&2
    exit 1
  fi
  echo "Refused to start with $name='$value'."
}

refuses PUBLIC_BASE_URL ""
refuses PUBLIC_BASE_URL "ftp://example.com"
refuses API_URL ""
