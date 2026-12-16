#!/usr/bin/env bash
# The restore drill (#52): restores the latest nightly database dump into a
# new, empty Neon branch, checks it, and times each step, following
# docs/runbooks/restore-database.md section B. Production is never touched:
# the script refuses production's address, read from Terraform's state, before
# it empties the branch or restores into it, and it runs every command itself.
# Run it from anywhere in the repo, on a machine with Docker, as the owner:
#   bash scripts/restore-drill.sh
# Everything above the "STAGES" marker is the wizard library, the same in every
# wizard script here: change it in all of them. The steps go below the marker.

set -euo pipefail

# ──────────────────────────────────────────────────────────────────────────
# Wizard library — delightful, consistent UX. Identical across every wizard.
# ──────────────────────────────────────────────────────────────────────────

if [[ -t 1 ]] && command -v tput >/dev/null 2>&1 && [[ "$(tput colors 2>/dev/null || echo 0)" -ge 8 ]]; then
  BOLD=$(tput bold); DIM=$(tput dim); RESET=$(tput sgr0)
  BLUE=$(tput setaf 4); GREEN=$(tput setaf 2); YELLOW=$(tput setaf 3); RED=$(tput setaf 1)
else
  BOLD=""; DIM=""; RESET=""; BLUE=""; GREEN=""; YELLOW=""; RED=""
fi

# Author sets this at the top of the stages section.
TOTAL_STAGES=0

_STAGE_INDEX=0
ENV_FILE="${ENV_FILE:-.env}"
WRITTEN_ENV=()    # KEYs written to ENV_FILE this run
WRITTEN_SECRET=() # secret NAMEs set this run
SKIPPED=()        # things we couldn't do (e.g. gh missing)

# _clear — wipe the terminal so only the current step is on screen. No-op when
# output isn't a terminal, so piped logs stay readable.
_clear() {
  [[ -t 1 ]] || return 0
  if command -v tput >/dev/null 2>&1; then tput clear; else printf '\033[2J\033[3J\033[H'; fi
}

# banner "Title" — opening frame: what this wizard does.
banner() {
  _clear
  printf '\n%s%s  %s%s\n' "$BOLD" "$BLUE" "$1" "$RESET"
  printf '%s  %s stages%s\n\n' "$DIM" "$TOTAL_STAGES" "$RESET"
  printf '%s  You drive the browser; this wizard tells you exactly what to do and\n' "$DIM"
  printf '  captures the values you copy back. Stop any time with Ctrl-C and re-run\n'
  printf '  later — it remembers values already saved.%s\n' "$RESET"
  pause "Ready to start?"
}

# stage "Name" — clear the screen, then announce a stage and show progress.
# Clearing keeps only the current step on screen.
stage() {
  _clear
  _STAGE_INDEX=$((_STAGE_INDEX + 1))
  printf '\n%s%s▸ Stage %s/%s · %s%s\n' \
    "$BOLD" "$BLUE" "$_STAGE_INDEX" "$TOTAL_STAGES" "$1" "$RESET"
}

# say "..." — a plain instruction line.
say()  { printf '  %s\n' "$1"; }
# step "..." — a numbered-feeling action the human takes in the browser.
step() { printf '  %s•%s %s\n' "$BLUE" "$RESET" "$1"; }
note() { printf '  %s%s%s\n' "$DIM" "$1" "$RESET"; }
warn() { printf '  %s⚠ %s%s\n' "$YELLOW" "$1" "$RESET"; }

# open_url URL — open in the human's browser, cross-platform incl. WSL.
open_url() {
  local url="$1"
  printf '  %s↗ opening%s %s\n' "$GREEN" "$RESET" "$url"
  { if   command -v wslview     >/dev/null 2>&1; then wslview "$url"
    elif command -v explorer.exe >/dev/null 2>&1; then explorer.exe "$url"
    elif command -v xdg-open    >/dev/null 2>&1; then xdg-open "$url"
    elif command -v open        >/dev/null 2>&1; then open "$url"
    else warn "couldn't open a browser — visit it manually: $url"; fi
  } >/dev/null 2>&1 || warn "couldn't open a browser — visit it manually: $url"
}

# pause "msg" — wait for the human to confirm they've done the manual part.
pause() {
  printf '  %s%s%s ' "$DIM" "${1:-Press Enter to continue}" "$RESET"
  read -r _ || true
}

# confirm "question" — y/N gate; returns success on yes.
confirm() {
  local reply=""
  printf '  %s? %s [y/N] ' "$YELLOW" "$1"
  read -r reply || true
  [[ "$reply" =~ ^[Yy] ]]
}

# _existing KEY — current value of KEY in ENV_FILE, if any.
_existing() {
  [[ -f "$ENV_FILE" ]] || return 1
  local line; line=$(grep -E "^${1}=" "$ENV_FILE" | tail -n1) || return 1
  printf '%s' "${line#*=}"
}

# ask KEY "Prompt" — read a value into $KEY. Offers the existing .env value as
# a default on re-runs (Enter keeps it). Visible input (non-secret).
ask() {
  local key="$1" prompt="$2" current input
  current=$(_existing "$key" || true)
  if [[ -n "$current" ]]; then
    printf '  %s%s%s %s[Enter keeps current]%s ' "$BOLD" "$prompt" "$RESET" "$DIM" "$RESET"
  else
    printf '  %s%s%s ' "$BOLD" "$prompt" "$RESET"
  fi
  read -r input || true
  [[ -z "$input" && -n "$current" ]] && input="$current"
  printf -v "$key" '%s' "$input"
}

# ask_secret KEY "Prompt" — like ask, but input is hidden.
ask_secret() {
  local key="$1" prompt="$2" current input
  current=$(_existing "$key" || true)
  if [[ -n "$current" ]]; then
    printf '  %s%s%s %s[Enter keeps current]%s ' "$BOLD" "$prompt" "$RESET" "$DIM" "$RESET"
  else
    printf '  %s%s%s ' "$BOLD" "$prompt" "$RESET"
  fi
  read -rs input || true
  printf '\n'
  [[ -z "$input" && -n "$current" ]] && input="$current"
  printf -v "$key" '%s' "$input"
}

# write_env KEY VALUE — upsert KEY=VALUE into ENV_FILE (creates it; replaces
# any existing line). Idempotent.
write_env() {
  local key="$1" value="$2" tmp
  touch "$ENV_FILE"
  tmp=$(mktemp)
  grep -vE "^${key}=" "$ENV_FILE" > "$tmp" || true
  printf '%s=%s\n' "$key" "$value" >> "$tmp"
  mv "$tmp" "$ENV_FILE"
  WRITTEN_ENV+=("$key")
  printf '  %s✓ wrote%s %s → %s\n' "$GREEN" "$RESET" "$key" "$ENV_FILE"
}

# set_secret NAME VALUE — set a GitHub Actions repo secret via gh. Falls back
# to a warning (and records it) if gh is unavailable or unauthenticated.
set_secret() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if printf '%s' "$value" | gh secret set "$name" >/dev/null 2>&1; then
      WRITTEN_SECRET+=("$name")
      printf '  %s✓ set%s GitHub secret %s\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub secret $name (set it manually: gh secret set $name)")
  warn "skipped GitHub secret $name — gh not ready; set it later"
}

# set_var NAME VALUE — set a GitHub Actions repo variable (non-secret).
set_var() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if gh variable set "$name" --body "$value" >/dev/null 2>&1; then
      printf '  %s✓ set%s GitHub variable %s\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub variable $name")
  warn "skipped GitHub variable $name — gh not ready; set it later"
}

# finish — clear, then a closing summary of everything configured.
finish() {
  _clear
  printf '\n%s%s  ✓ Setup complete%s\n' "$BOLD" "$GREEN" "$RESET"
  (( ${#WRITTEN_ENV[@]} ))    && note "wrote ${#WRITTEN_ENV[@]} value(s) to $ENV_FILE: ${WRITTEN_ENV[*]}"
  (( ${#WRITTEN_SECRET[@]} )) && note "set ${#WRITTEN_SECRET[@]} GitHub secret(s): ${WRITTEN_SECRET[*]}"
  if (( ${#SKIPPED[@]} )); then
    printf '\n'; warn "still to do by hand:"
    for s in "${SKIPPED[@]}"; do note "  - $s"; done
  fi
  printf '\n'
}

# ──────────────────────────────────────────────────────────────────────────
# STAGES — author this section. One stage() per step the human takes.
# Replace the example below. Set TOTAL_STAGES to match the stages you write.
# ──────────────────────────────────────────────────────────────────────────

TOTAL_STAGES=8

# From the repo's root, wherever it's run from.
cd "$(dirname "$0")/.."
# Under infra/, which the toolbox mounts at /infra, and gitignored: the dump holds every member's data.
DRILL_DIR="infra/.restore-drill"
DUMP_FILE="$DRILL_DIR/restore.dump"

# toolbox "command" — run in the infra toolbox (docs/runbooks/restore-database.md), signed in to Azure.
toolbox() { docker compose -f infra/compose.yml run --rm -T infra sh -c "$1"; }
# The backup job's own Postgres image (infra/modules/backup/main.tf), so pg_restore is the pg_dump that wrote
# the dumps: a newer dump's archive is refused by an older pg_restore. Bump it with that one and
# scripts/release-fresh-database.sh's, by hand, to docker-compose.yml's: Dependabot can't see images named in
# scripts, and scripts/check-pins.sh fails CI while they differ (docs/architecture.md, "Pins").
POSTGRES_IMAGE="postgres:18-alpine@sha256:160c9d77c84f677c94b26bd4756374f9e5a482a2d225b727776e4d8ad864bf58"
# pg "command" — run in that client, with the branch's address in $PGURI. Docker takes it by name from this
# command's environment, so the password is never on a command line, where any local user could read it.
# It mounts no folder: a file goes in on stdin (stage 6), so nothing depends on how Docker shares this
# machine's folders with a container, which on the owner's machine left the dump out (2026-12-02, #52).
pg() { PGURI="$BRANCH_URI_FULL" docker run --rm -i -e PGURI "$POSTGRES_IMAGE" sh -c "$1"; }
now() { date +%s; }
took() { local seconds=$(($2 - $1)); printf '%dm %02ds' $((seconds / 60)) $((seconds % 60)); }

DRILL_DATE="$(date -u '+%Y-%m-%d %H:%M UTC')"
BRANCH_NAME="restore-drill-$(date -u '+%Y%m%d')"

banner "Restore drill (#52)"

# ── 1 ─────────────────────────────────────────────────────────────────────
stage "Before you start"
say "This restores the latest nightly dump into a new, empty Neon branch, checks"
say "it, and times each step. Production isn't changed, and the app isn't switched."
say "At the end it prints a record for the runbook."
command -v docker >/dev/null 2>&1 || { warn "Docker isn't installed or not on PATH."; exit 1; }
[[ -f infra/.env ]] || { warn "infra/.env is missing: scripts/setup-hosting.sh writes it."; exit 1; }
mkdir -p "$DRILL_DIR"
note "Working folder: $DRILL_DIR (gitignored)."
pause "Press Enter to start the clock"
STARTED=$(now)

# ── 2 ─────────────────────────────────────────────────────────────────────
stage "Sign in to Azure"
if toolbox "az account show --query name -o tsv" >/dev/null 2>&1; then
  say "Signed in already: $(toolbox "az account show --query name -o tsv")"
else
  say "The toolbox isn't signed in. It shows a code: open the address it gives and enter it."
  docker compose -f infra/compose.yml run --rm infra az login --use-device-code >/dev/null
fi
note "Reading the backup storage's name from Terraform (a few seconds)…"
# shellcheck disable=SC2016 # expanded in the container, not here
read -r ACCOUNT CONTAINER_ID < <(toolbox 'sh ./init.sh -input=false >/dev/null && printf "%s %s\n" "$(terraform output -raw backup_storage_account)" "$(terraform output -raw backup_container_id)"')
# Production's direct host, so stage 5 can refuse it: an attribute in the state, no output needed.
PROD_HOST=$(toolbox "terraform state show -no-color module.database.neon_project.this" | sed -n 's/^ *database_host *= *"\(.*\)"$/\1/p')
[[ -n "$PROD_HOST" ]] || { warn "Couldn't read production's database host from Terraform's state: stopping."; exit 1; }
say "Backup storage: $ACCOUNT"
say "Production's database: $PROD_HOST (the one this drill refuses)"
pause

# ── 3 ─────────────────────────────────────────────────────────────────────
stage "Find the latest dump"
T3=$(now)
latest() {
  toolbox "az storage blob list --auth-mode login --account-name '$ACCOUNT' --container-name backups --prefix dumps/ \
    --query 'sort_by([], &name)[-1].[name, properties.contentLength]' -o tsv"
}
if ! LATEST=$(latest 2>/dev/null); then
  say "Reading dumps needs Storage Blob Data Reader on the backups container (once; Owner doesn't include it)."
  if confirm "Grant it to yourself now?"; then
    toolbox "az role assignment create --assignee \"\$(az ad signed-in-user show --query id -o tsv)\" \
      --role 'Storage Blob Data Reader' --scope '$CONTAINER_ID' -o none"
    say "Granted. Azure takes a minute or two to apply it."
    pause "Wait two minutes, then press Enter"
  fi
  LATEST=$(latest) || { warn "Still can't list the dumps: see the runbook, section B.1."; exit 1; }
fi
# az's tsv prints a list's two values one per line (and tab-separated in some versions), so take the two words
# either way. Bash would read a size that isn't a number as a variable inside $((…)): "dumps: unbound variable".
read -r DUMP DUMP_SIZE <<<"$(printf '%s' "$LATEST" | tr '\t\n' '  ')"
if [[ -z "${DUMP:-}" || ! "${DUMP_SIZE:-}" =~ ^[0-9]+$ ]]; then
  warn "Couldn't read the latest dump's name and size from Azure's answer: '${LATEST}'."
  warn "Is there a dump in the backups container under dumps/ yet? See the runbook, section B.1."
  exit 1
fi
say "Latest dump: $DUMP ($((DUMP_SIZE / 1024)) KiB)"
if ! confirm "Restore this one?"; then
  ask DUMP "Name of the dump to restore instead (dumps/…):"
fi
T3_DONE=$(now)

# ── 4 ─────────────────────────────────────────────────────────────────────
stage "Download it"
T4=$(now)
toolbox "az storage blob download --auth-mode login --account-name '$ACCOUNT' --container-name backups \
  --name '$DUMP' --file /infra/.restore-drill/restore.dump -o none --no-progress"
DUMP_SIZE=$(wc -c < "$DUMP_FILE" | tr -d ' ')
T4_DONE=$(now)
say "Downloaded $((DUMP_SIZE / 1024)) KiB in $(took "$T4" "$T4_DONE")."
pause

# ── 5 ─────────────────────────────────────────────────────────────────────
stage "Make an empty Neon branch"
T5=$(now)
open_url "https://console.neon.tech/app/projects"
step "Open the project, then Branches → Create branch."
step "Name it $BRANCH_NAME, parent production, with current data. Create it."
step "Connect → the new branch, database tennis, connection pooling OFF → copy the connection string."
note "Run no SQL yourself: this script empties the branch, once it has checked it isn't production."
while true; do
  ask_secret BRANCH_URI "Paste the branch's connection string (hidden):"
  case "$BRANCH_URI" in
    postgres://* | postgresql://*) ;;
    *) warn "That isn't a postgresql:// address."; continue ;;
  esac
  if [[ "$BRANCH_URI" == *-pooler.* ]]; then
    warn "That's the pooled address: turn connection pooling off and copy it again."
    continue
  fi
  # The host: after the credentials' @, up to the port or the database.
  BRANCH_HOST="${BRANCH_URI#*://}"
  BRANCH_HOST="${BRANCH_HOST##*@}"
  BRANCH_HOST="${BRANCH_HOST%%[:/?]*}"
  if [[ "$BRANCH_HOST" == "$PROD_HOST" ]]; then
    warn "That's production's address ($PROD_HOST), not the new branch's. Nothing was changed."
    warn "In the Connect dialog, pick $BRANCH_NAME, then copy again."
    continue
  fi
  break
done
# Verify Neon's certificate, as the runbook does.
BRANCH_URI_FULL="${BRANCH_URI%%\?*}?sslmode=verify-full&sslrootcert=system"
# shellcheck disable=SC2016 # expanded in the container, not here
TABLES=$(pg 'psql "$PGURI" -At -c "SELECT count(*) FROM pg_tables WHERE schemaname = '"'"'public'"'"'"') || {
  warn "Couldn't connect with that address."
  exit 1
}
say "Connected to $BRANCH_HOST: a copy of production with $TABLES tables, which the restore replaces."
confirm "Empty this branch, $BRANCH_NAME, now? (It drops its tables, not production's.)" || { warn "Stopped before changing anything."; exit 1; }
# pg_restore puts the schema back as well, so it needs an empty one.
# shellcheck disable=SC2016 # expanded in the container, not here
pg 'psql "$PGURI" -v ON_ERROR_STOP=1 -q -c "SET client_min_messages = warning; DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'
T5_DONE=$(now)
say "Emptied: the branch is ready to restore into."
pause

# ── 6 ─────────────────────────────────────────────────────────────────────
stage "Restore"
say "pg_restore puts $DUMP into $BRANCH_NAME."
confirm "Restore now?" || { warn "Stopped before restoring."; exit 1; }
T6=$(now)
# shellcheck disable=SC2016 # expanded in the container, not here
# The dump goes in on stdin and is written inside the container first, so pg_restore reads a file it can seek in,
# as it would read the downloaded one (pg_restore reads stdin itself too, but only front to back).
pg 'cat > /tmp/restore.dump && pg_restore --no-owner --no-privileges --exit-on-error --dbname="$PGURI" /tmp/restore.dump' < "$DUMP_FILE"
T6_DONE=$(now)
say "Restored in $(took "$T6" "$T6_DONE")."
pause

# ── 7 ─────────────────────────────────────────────────────────────────────
stage "Check the restored data"
T7=$(now)
# shellcheck disable=SC2016 # expanded in the container, not here
COUNTS=$(pg 'psql "$PGURI" -At -F " " -c "SELECT (SELECT count(*) FROM \"Users\"), (SELECT count(*) FROM \"Players\"), (SELECT count(*) FROM \"Clubs\"), (SELECT count(*) FROM \"Leagues\"), (SELECT count(*) FROM \"Games\"), (SELECT max(\"MigrationId\") FROM \"__EFMigrationsHistory\")"')
read -r USERS PLAYERS CLUBS LEAGUES GAMES RESTORED_MIGRATION <<< "$COUNTS"
CODE_MIGRATION=$(find api/src/SocialTennis.Api/Migrations -name '2*.cs' ! -name '*.Designer.cs' -exec basename {} .cs \; | sort | tail -n1)
say "Users $USERS · Players $PLAYERS · Clubs $CLUBS · Leagues $LEAGUES · Games $GAMES"
say "Latest migration in the dump: $RESTORED_MIGRATION"
say "Latest migration in this code: $CODE_MIGRATION"
[[ "$RESTORED_MIGRATION" > "$CODE_MIGRATION" ]] && warn "The dump is newer than this code: deploy that code before switching to a restore."
if confirm "Do the counts look right for the dump's time?"; then CHECK="The counts looked right"; else CHECK="The counts did NOT look right"; fi
T7_DONE=$(now)

# ── 8 ─────────────────────────────────────────────────────────────────────
stage "Clean up and record"
step "Neon console → Branches → $BRANCH_NAME → Delete. (It's a drill: nothing points at it.)"
pause "Press Enter once it's deleted"
if confirm "Delete the downloaded dump ($DUMP_FILE)? It holds every member's data."; then
  rm -f "$DUMP_FILE"
  CLEANED="the dump file was deleted"
else
  CLEANED="the dump file was kept in $DUMP_FILE"
fi
FINISHED=$(now)
RECORD="$DRILL_DIR/record-$(date -u '+%Y%m%d-%H%M').md"
# A row for the runbook's Drill table: Date | Kind | Time taken | Notes.
# shellcheck disable=SC2016 # the backticks are Markdown, not a command
printf '| %s | Dump (B): `%s` | %s | Finding it %s, downloading %s, the empty branch %s, restoring %s, checking %s. %s Users, %s Players, %s Clubs, %s Leagues, %s Games; latest migration `%s`. %s; %s. |\n' \
  "${DRILL_DATE%% *}" "$DUMP" "$(took "$STARTED" "$FINISHED")" \
  "$(took "$T3" "$T3_DONE")" "$(took "$T4" "$T4_DONE")" "$(took "$T5" "$T5_DONE")" "$(took "$T6" "$T6_DONE")" "$(took "$T7" "$T7_DONE")" \
  "$USERS" "$PLAYERS" "$CLUBS" "$LEAGUES" "$GAMES" "$RESTORED_MIGRATION" "$CHECK" "$CLEANED" > "$RECORD"
say "The record, also saved in $RECORD:"
printf '\n'
cat "$RECORD"
printf '\n'
say "Add it to the Drill table in docs/runbooks/restore-database.md, or send it to Claude to add."
pause "Press Enter to finish"
# ──────────────────────────────────────────────────────────────────────────

finish
