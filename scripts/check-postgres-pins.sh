#!/usr/bin/env sh
# Fails when the files that pin the Postgres image don't all pin the same one,
# tag and digest. Dependabot moves docker-compose.yml's; it can't see the
# other three, which are bumped by hand (docs/architecture.md, "Pins"), and
# which trailed it unnoticed until #535. The backup job's pg_dump writes the
# dumps and the two scripts' pg_restore reads them, so those three must match
# each other; matching compose's keeps them moving. CI runs it in infra.yml's
# validate job. It needs only grep, so it runs the same way anywhere:
#
#   scripts/check-postgres-pins.sh
set -eu
cd "$(dirname "$0")/.."

pins=""
for file in docker-compose.yml infra/modules/backup/main.tf scripts/restore-drill.sh scripts/release-fresh-database.sh; do
  pin="$(grep -o 'postgres:[^@" ]*@sha256:[0-9a-f]\{64\}' "$file" | sort -u)"
  if [ "$(printf '%s' "$pin" | grep -c .)" != 1 ]; then
    echo "::error file=${file}::Expected one Postgres pin (postgres:<tag>@sha256:<digest>) in ${file}, found: ${pin:-none}"
    exit 1
  fi
  echo "${pin}  ${file}"
  pins="${pins}${pin}
"
done

if [ "$(printf '%s' "$pins" | sort -u | grep -c .)" != 1 ]; then
  echo "::error::The Postgres pins above differ. Give all four files docker-compose.yml's tag and digest (docs/architecture.md, \"Pins\")."
  exit 1
fi
