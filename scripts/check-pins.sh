#!/usr/bin/env sh
# Fails when files that must pin the same image don't, tag and digest.
# Dependabot moves docker-compose.yml's Postgres and infra/Dockerfile's Azure
# CLI; it can't see the copies in Terraform and the scripts, which are bumped
# by hand (docs/architecture.md, "Pins"). The backup job's pg_dump writes the
# dumps and the restore drill's pg_restore reads them, so those two must match;
# matching compose's keeps them moving. CI runs it in infra.yml's validate job. It
# needs only grep, so it runs the same way anywhere:
#
#   scripts/check-pins.sh
set -eu
cd "$(dirname "$0")/.."

# same_pin NAME PATTERN FILE...: each file holds one pin matching PATTERN, and all hold the same one.
same_pin() {
  name=$1 pattern=$2
  shift 2
  pins=""
  for file in "$@"; do
    pin="$(grep -o "$pattern" "$file" | sort -u)"
    if [ "$(printf '%s' "$pin" | grep -c .)" != 1 ]; then
      echo "::error file=${file}::Expected one ${name} pin (<image>:<tag>@sha256:<digest>) in ${file}, found: ${pin:-none}"
      exit 1
    fi
    echo "${pin}  ${file}"
    pins="${pins}${pin}
"
  done
  if [ "$(printf '%s' "$pins" | sort -u | grep -c .)" != 1 ]; then
    echo "::error::The ${name} pins above differ. Give every file the first one's tag and digest (docs/architecture.md, \"Pins\")."
    exit 1
  fi
}

same_pin Postgres 'postgres:[^@" ]*@sha256:[0-9a-f]\{64\}' \
  docker-compose.yml infra/modules/backup/main.tf scripts/restore-drill.sh
same_pin "Azure CLI" 'azure-cli:[^@" ]*@sha256:[0-9a-f]\{64\}' \
  infra/Dockerfile infra/modules/backup/main.tf
same_pin Playwright 'playwright:[^@" ]*@sha256:[0-9a-f]\{64\}' \
  docker-compose.yml docker-compose.guide.yml
