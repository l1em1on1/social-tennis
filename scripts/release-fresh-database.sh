#!/usr/bin/env bash
# The release on an empty database (#535). The API's
# migrations are now one InitialCreate, and production's data goes: this backs
# the database up, stops the API (deactivates its active revision, so the old
# API can't start and build the old schema again), empties production's
# database as the tennis role, has you run the deploy with skip_backup, and
# checks that the new API migrated the empty database. Then the first Admin
# signs in and creates the Club. It runs every command itself, and asks before
# each change. Run it from anywhere in the repo, on an up-to-date main, on a
# machine with Docker, as the owner:
#   bash scripts/release-fresh-database.sh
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

TOTAL_STAGES=10

# From the repo's root, wherever it's run from.
cd "$(dirname "$0")/.."

# toolbox "command" — run in the infra toolbox (infra/compose.yml), signed in to Azure.
toolbox() { docker compose -f infra/compose.yml run --rm -T infra sh -c "$1" | tr -d '\r'; }
# The backup job's own Postgres image (infra/modules/backup/main.tf), as scripts/restore-drill.sh uses. Bump the
# three together, by hand, to docker-compose.yml's: Dependabot can't see images named in scripts, and
# scripts/check-pins.sh fails CI while they differ (docs/architecture.md, "Pins").
POSTGRES_IMAGE="postgres:18-alpine@sha256:160c9d77c84f677c94b26bd4756374f9e5a482a2d225b727776e4d8ad864bf58"
# pg "command" — run in that client, with production's address in $PGURI. Docker takes it by name from
# this command's environment, so the password is never on a command line.
pg() { PGURI="$DB_URI_FULL" docker run --rm -i -e PGURI "$POSTGRES_IMAGE" sh -c "$1"; }
# Azure Resource Manager through `az rest`, as deploy.yml does, with the API version it uses.
ARM="https://management.azure.com"
API_VERSION="api-version=2024-03-01"
# active_revisions — the API's active revisions, one name per line.
active_revisions() {
  toolbox "az rest --method get --url '$ARM$APP/revisions?$API_VERSION' --query 'value[?properties.active].name' -o tsv"
}
# activate NAME — start a revision again: the way back from stage 6.
activate() { toolbox "az rest --method post --url '$ARM$APP/revisions/$1/activate?$API_VERSION' -o none"; }
# offer_restart — after stopping the API and before emptying the database, put it back as it was.
offer_restart() {
  [[ -n "${STOPPED:-}" ]] || return 0
  if confirm "Start the old API again, as it was before stage 6?"; then
    # shellcheck disable=SC2086 # one revision name per word
    for revision in $STOPPED; do activate "$revision"; done
    say "Started again: $STOPPED. Production is as it was."
  else
    warn "The API stays stopped. To start it: az rest --method post --url '$ARM$APP/revisions/<name>/activate?$API_VERSION'"
    note "for each of: $STOPPED (in the infra toolbox)."
  fi
}
# sql "statements" — run on production, unaligned, fields split by a space. The SQL goes in on stdin,
# so its quotes need no escaping for the shell in the container.
# shellcheck disable=SC2016 # expanded in the container, not here
sql() { pg 'psql "$PGURI" -X -At -F " " -v ON_ERROR_STOP=1 -f -' <<<"$1"; }
# public_tables — how many tables production's public schema holds.
public_tables() { sql "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'"; }
# migrations — the IDs in EF Core's history table, in order, on one line.
migrations() { sql 'SELECT string_agg("MigrationId", '"' '"' ORDER BY "MigrationId") FROM "__EFMigrationsHistory"'; }
STOPPED=""
RUN_URL=""

MIGRATIONS_DIR="api/src/SocialTennis.Api/Migrations"
# migrations_at COMMIT — that commit's migrations, in order on one line, as the history lists them once
# migrated. Read from git, not this checkout, so they're the deployed images' own.
migrations_at() {
  git ls-tree --name-only "$1" "$MIGRATIONS_DIR/" |
    sed -n '/\.Designer\.cs$/d; s|^.*/\(2[^/]*\)\.cs$|\1|p' | sort | tr '\n' ' ' | sed 's/ $//'
}
OLD_FIRST="20261205175224_InitialCreate" # the first of the eight migrations before the reset
RELEASE_DATE="$(date -u '+%Y-%m-%d %H:%M UTC')"

banner "Release on an empty database (#535)"

# ── 1 ─────────────────────────────────────────────────────────────────────
stage "Before you start"
say "This releases the reset migrations (#535), once."
warn "Production's data goes: every User, Player, Club, League, Social and score."
say "In order: a backup, the API stopped, production's database emptied, the deploy"
say "(you approve it on GitHub), checks, and then you sign in and create the Club."
say "Don't deploy the reset any other way first: the new API can't start on the old schema."
command -v docker >/dev/null 2>&1 || { warn "Docker isn't installed or not on PATH."; exit 1; }
[[ -f infra/.env ]] || { warn "infra/.env is missing: scripts/setup-hosting.sh writes it."; exit 1; }
if ! command -v gh >/dev/null 2>&1 || ! gh auth status >/dev/null 2>&1; then
  warn "The GitHub CLI isn't installed or signed in (gh auth login): it finds the images and runs the deploy."
  exit 1
fi
# What runs on a timer while the API is stopped: a job fails on the empty database, and the nightly backup
# would dump it; the uptime check would open an issue. None of it harms, but it's better avoided.
SOON=()
NOW_MINUTES=$((10#$(date -u +%H) * 60 + 10#$(date -u +%M)))
for event in "00:15 auto-roll" "02:30 nightly-backup" "03:00 purge-tokens" "03:30 purge-inactive-accounts" \
  "07:00 uptime-check" "12:00 uptime-check" "18:00 uptime-check"; do
  at="${event%% *}"
  ahead=$(((10#${at%:*} * 60 + 10#${at#*:} - NOW_MINUTES + 1440) % 1440))
  if ((ahead < 45)); then SOON+=("${event#* } at $at UTC, in $ahead minutes"); fi
done
if ((${#SOON[@]})); then
  warn "Due while the API would be stopped (it's $(date -u '+%H:%M') UTC now):"
  for s in "${SOON[@]}"; do note "  - $s"; done
  confirm "Go on anyway? (No: run this again in an hour.)" || exit 1
fi
note "Nothing changes until stage 5 asks you."
pause "Press Enter to start"

# ── 2 ─────────────────────────────────────────────────────────────────────
stage "Sign in to Azure"
if toolbox "az account show --query name -o tsv" >/dev/null 2>&1; then
  say "Signed in already: $(toolbox "az account show --query name -o tsv")"
else
  say "The toolbox isn't signed in. It shows a code: open the address it gives and enter it."
  docker compose -f infra/compose.yml run --rm infra az login --use-device-code >/dev/null
fi
note "Reading names from Terraform (a few seconds)…"
# shellcheck disable=SC2016 # expanded in the container, not here
read -r SUBSCRIPTION RESOURCE_GROUP API_APP APP_URL < <(toolbox 'sh ./init.sh -input=false >/dev/null && printf "%s %s %s %s\n" "${ARM_SUBSCRIPTION_ID:-$(az account show --query id -o tsv)}" "$(terraform output -raw resource_group)" "$(terraform output -raw api_app_name)" "$(terraform output -raw url)"') || true
# Production's direct host, so stage 4 takes only its address: an attribute in the state, no output needed.
PROD_HOST=$(toolbox "terraform state show -no-color module.database.neon_project.this" | sed -n 's/^ *database_host *= *"\(.*\)"$/\1/p')
if [[ -z "${APP_URL:-}" || -z "$PROD_HOST" ]]; then
  warn "Couldn't read the app's names, or production's database host, from Terraform: stopping."
  exit 1
fi
APP="/subscriptions/$SUBSCRIPTION/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.App/containerApps/$API_APP"
JOB="/subscriptions/$SUBSCRIPTION/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.App/jobs/job-backup-database"
say "The app: $APP_URL"
say "The API: $API_APP, in $RESOURCE_GROUP"
say "Production's database: $PROD_HOST"
pause

# ── 3 ─────────────────────────────────────────────────────────────────────
stage "Check the new images are published"
say "The deploy runs the newest images published from main. They must hold the reset."
# fetch_main — bring origin/main up to date, saying so when it can't.
fetch_main() {
  git fetch -q origin main && return 0
  warn "Couldn't fetch main from origin: git's message is above."
  return 1
}
fetch_main || exit 1
# Main's first migration: the reset's InitialCreate once #535 has merged.
INITIAL=$(migrations_at origin/main)
INITIAL="${INITIAL%% *}"
if [[ "$INITIAL" != *_InitialCreate || "$INITIAL" == "$OLD_FIRST" ]]; then
  warn "main's migrations start at ${INITIAL:-nothing}, not the reset's InitialCreate: merge #535 first."
  exit 1
fi
RESET_SHA=$(git log -1 --format=%H origin/main -- "$MIGRATIONS_DIR/$INITIAL.cs")
say "The reset on main: $(git log -1 --format='%h %s' "$RESET_SHA")"
while true; do
  # Each time round, so a commit merged since the last look is known here too.
  if ! fetch_main; then
    pause "Press Enter to try again"
    continue
  fi
  read -r PUBLISHED STATUS CONCLUSION < <(gh run list --workflow deploy.yml --branch main --event push --limit 1 \
    --json headSha,status,conclusion -q '.[0] | "\(.headSha) \(.status) \(.conclusion)"') || true
  if [[ "${STATUS:-}" == completed && "${CONCLUSION:-}" != success ]]; then
    warn "The newest publish run, for ${PUBLISHED:0:7}, ended ${CONCLUSION:-unknown}: fix it before releasing."
    exit 1
  fi
  if [[ "${STATUS:-}" == completed ]]; then
    if ! git cat-file -e "${PUBLISHED:-none}^{commit}" 2>/dev/null; then
      warn "The newest publish run is for ${PUBLISHED:-no commit}, which main, just fetched, doesn't have: stopping."
      exit 1
    fi
    git merge-base --is-ancestor "$RESET_SHA" "$PUBLISHED" && break
  fi
  say "The images for the reset aren't published yet (newest run: ${PUBLISHED:0:7}, ${STATUS:-none})."
  pause "Wait a few minutes, then press Enter to look again"
done
say "Published: ${PUBLISHED:0:7} ($(git log -1 --format=%s "$PUBLISHED")), which holds the reset."
# What the deploy (stage 8, for exactly this commit) will run, and so what stage 9 expects in the history.
CODE_MIGRATIONS=$(migrations_at "$PUBLISHED")
say "Its migrations: $CODE_MIGRATIONS"
# The way back if the release fails: the newest commit before the reset that has images.
SUCCEEDED=$(gh run list --workflow deploy.yml --branch main --event push --limit 100 \
  --json headSha,conclusion -q '.[] | select(.conclusion == "success") | .headSha')
ROLLBACK_SHA=""
for sha in $(git rev-list -n 100 "$RESET_SHA^"); do
  if grep -qx "$sha" <<<"$SUCCEEDED"; then
    ROLLBACK_SHA="$sha"
    break
  fi
done
if [[ -n "$ROLLBACK_SHA" ]]; then
  note "The way back, if it comes to it: ${ROLLBACK_SHA:0:7}, the newest published commit before the reset."
else
  warn "No published commit before the reset in main's last 100: a rollback would need one found by hand."
fi
pause

# ── 4 ─────────────────────────────────────────────────────────────────────
stage "Connect to production's database"
open_url "https://console.neon.tech/app/projects"
step "Open the project, then Connect."
step "Branch production, database tennis, role tennis, connection pooling OFF: copy the connection string."
note "It's only read here. The database is emptied in stage 7, after you confirm."
while true; do
  ask_secret DB_URI "Paste the connection string (hidden):"
  case "$DB_URI" in
    postgres://* | postgresql://*) ;;
    *) warn "That isn't a postgresql:// address."; continue ;;
  esac
  if [[ "$DB_URI" == *-pooler.* ]]; then
    warn "That's the pooled address: turn connection pooling off and copy it again."
    continue
  fi
  # The role: before the credentials' colon. The host: after the @, up to the port or the database.
  # The database: after the host's slash, up to the options.
  DB_USER="${DB_URI#*://}"
  DB_USER="${DB_USER%%[:@]*}"
  DB_HOST="${DB_URI##*@}"
  DB_HOST="${DB_HOST%%[:/?]*}"
  DB_NAME="${DB_URI##*@}"
  DB_NAME="${DB_NAME#*/}"
  DB_NAME="${DB_NAME%%\?*}"
  if [[ "$DB_HOST" != "$PROD_HOST" ]]; then
    warn "That's $DB_HOST, not production's $PROD_HOST: pick the production branch."
    continue
  fi
  if [[ "$DB_USER" != tennis || "$DB_NAME" != tennis ]]; then
    warn "That's role $DB_USER, database $DB_NAME: pick role tennis and database tennis, which own the app's tables."
    continue
  fi
  break
done
# Verify Neon's certificate, as the runbook does.
DB_URI_FULL="${DB_URI%%\?*}?sslmode=verify-full&sslrootcert=system"
TABLES=$(public_tables) || { warn "Couldn't connect with that address."; exit 1; }
if ((TABLES == 0)); then
  HISTORY=""
  say "Production's database is empty already: a run before this one emptied it."
else
  HISTORY=$(migrations)
  read -r USERS CLUBS LEAGUES < <(sql 'SELECT (SELECT count(*) FROM "Users"), (SELECT count(*) FROM "Clubs"), (SELECT count(*) FROM "Leagues")')
  if [[ "${HISTORY%% *}" == "$INITIAL" ]]; then
    say "Released already: production's migrations start at $INITIAL."
    say "$TABLES tables, $USERS Users, $CLUBS Clubs. Nothing to do: stopping without changing anything."
    exit 0
  fi
  say "Production: $TABLES tables, $USERS Users, $CLUBS Clubs, $LEAGUES Leagues."
  say "Its migrations: $(wc -w <<<"$HISTORY" | tr -d ' '), the latest ${HISTORY##* }."
fi
pause

# ── 5 ─────────────────────────────────────────────────────────────────────
stage "Back up the database"
# The dump that holds production's data, named for the rollback text in stage 9 and the record.
BACKUP="the newest dump from before an earlier run emptied the database (its stage 5)"
if ((TABLES == 0)); then
  say "Skipped: the database is empty, and a dump of nothing would be the newest one,"
  say "the one a restore picks first. The dump from the earlier run holds the data."
else
  say "The backup job dumps production now, as a deploy does before it applies."
  say "Its dump is kept 14 days. Keep it until stage 9 has checked the release."
  note "Neon's point-in-time history also reaches back 6 hours (docs/runbooks/restore-database.md)."
  confirm "Back up now?" || { warn "Stopped before changing anything."; exit 1; }
  # The job names its dump dumps/<UTC time>.dump when it uploads (infra/modules/backup), so between these.
  BACKUP_FROM=$(date -u +%Y-%m-%dT%H%MZ)
  EXECUTION=$(toolbox "az rest --method post --url '$ARM$JOB/start?$API_VERSION' --query name -o tsv")
  if [[ -z "$EXECUTION" ]]; then
    EXECUTION=$(toolbox "az rest --method get --url '$ARM$JOB/executions?$API_VERSION' --query 'sort_by(value, &properties.startTime)[-1].name' -o tsv")
  fi
  say "Started $EXECUTION. Waiting for it (up to 15 minutes)…"
  BACKUP_STATUS=""
  for _ in $(seq 1 60); do
    BACKUP_STATUS=$(toolbox "az rest --method get --url '$ARM$JOB/executions/$EXECUTION?$API_VERSION' --query properties.status -o tsv")
    case "$BACKUP_STATUS" in
      Succeeded | Failed | Stopped | Degraded) break ;;
    esac
    sleep 10
  done
  if [[ "$BACKUP_STATUS" != Succeeded ]]; then
    warn "The backup ended ${BACKUP_STATUS:-unfinished}: nothing else was changed."
    note "Its logs: Azure portal → Container Apps → job-backup-database → Execution history."
    exit 1
  fi
  BACKUP_TO=$(date -u +%Y-%m-%dT%H%MZ)
  if [[ "$BACKUP_FROM" == "$BACKUP_TO" ]]; then
    BACKUP="dumps/$BACKUP_FROM.dump (backup run $EXECUTION)"
  else
    BACKUP="dumps/<time>.dump, its time from $BACKUP_FROM to $BACKUP_TO (backup run $EXECUTION)"
  fi
  say "Backed up: $BACKUP, in the backup storage."
fi
pause

# ── 6 ─────────────────────────────────────────────────────────────────────
stage "Stop the API"
say "The API migrates its database when it starts. The old one, started on an empty"
say "database, would build the old schema again. Azure keeps the old revision serving"
say "until the deploy's new one is ready, so it's stopped first: deactivating a revision"
say "stops its replicas, and the deploy's new revision takes its place."
ACTIVE=$(active_revisions)
if [[ -z "$ACTIVE" ]]; then
  say "No revision of the API is active: it's stopped already."
else
  say "Active now: $(tr '\n' ' ' <<<"$ACTIVE")"
  warn "From now until the deploy has finished, the app can't reach the API."
  confirm "Stop the API now?" || { warn "Stopped. Only the backup was taken."; exit 1; }
  # shellcheck disable=SC2086 # one revision name per word
  for revision in $ACTIVE; do
    if ! toolbox "az rest --method post --url '$ARM$APP/revisions/$revision/deactivate?$API_VERSION' -o none"; then
      warn "Azure refused to deactivate $revision (the message is above). The database is as it was."
      STOPPED=$(comm -23 <(sort <<<"$ACTIVE") <(active_revisions | sort) | tr '\n' ' ')
      offer_restart
      note "Send the message to Claude, to find another way to stop the API."
      exit 1
    fi
  done
  STOPPED=$(tr '\n' ' ' <<<"$ACTIVE")
  LEFT=$(active_revisions)
  if [[ -n "$LEFT" ]]; then
    warn "Still active: $LEFT. The database is as it was."
    offer_restart
    exit 1
  fi
  say "Stopped: $STOPPED. No revision of the API is active."
fi
pause

# ── 7 ─────────────────────────────────────────────────────────────────────
stage "Empty production's database"
if ((TABLES == 0)) && (($(public_tables) == 0)); then
  say "Empty already: nothing to do."
else
  # Again, in case anything changed since stage 4.
  read -r USERS CLUBS < <(sql 'SELECT (SELECT count(*) FROM "Users"), (SELECT count(*) FROM "Clubs")')
  say "Production ($PROD_HOST) holds $USERS Users and $CLUBS Clubs."
  say "Emptying drops its public schema, and everything in it, and makes the schema again"
  say "as the tennis role. The database, its role and its address stay as they are."
  warn "There's no undo here but the backup (stage 5) and Neon's 6 hours of history."
  ask TYPED "To empty production's database, type: empty production"
  if [[ "$TYPED" != "empty production" ]]; then
    warn "Not emptied."
    offer_restart
    exit 1
  fi
  # One transaction: the schema is dropped and made again, or nothing changes.
  # shellcheck disable=SC2016 # expanded in the container, not here
  pg 'psql "$PGURI" -X -q -1 -v ON_ERROR_STOP=1 -f -' <<<'SET client_min_messages = warning; DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
  LEFT=$(public_tables)
  if [[ "$LEFT" != 0 ]]; then
    warn "$LEFT tables are left: stopping. The API is still stopped."
    exit 1
  fi
  say "Emptied: production's database has no tables."
fi
EMPTIED_AT="$(date -u '+%H:%M UTC')"
pause

# ── 8 ─────────────────────────────────────────────────────────────────────
stage "Deploy"
say "Now the deploy workflow, for ${PUBLISHED:0:7}'s images, with skip_backup ticked: a backup"
say "now would dump the empty database, and that dump would be the newest, the one a restore picks first."
BEFORE_RUN=$(gh run list --workflow deploy.yml --event workflow_dispatch --limit 1 --json databaseId -q '.[0].databaseId // empty')
confirm "Start the deploy on main?" || { warn "Not deployed. The API is stopped and the database empty: run this again."; exit 1; }
gh workflow run deploy.yml --ref main -f image_tag="$PUBLISHED" -f skip_backup=true
RUN_ID=""
for _ in $(seq 1 30); do
  RUN_ID=$(gh run list --workflow deploy.yml --event workflow_dispatch --limit 1 --json databaseId -q '.[0].databaseId // empty')
  [[ -n "$RUN_ID" && "$RUN_ID" != "$BEFORE_RUN" ]] && break
  RUN_ID=""
  sleep 2
done
if [[ -z "$RUN_ID" ]]; then
  warn "Couldn't find the run. Open GitHub → Actions → deploy, and follow the newest run."
  open_url "https://github.com/$(gh repo view --json nameWithOwner -q .nameWithOwner)/actions/workflows/deploy.yml"
  pause "Press Enter once it has finished"
  DEPLOYED="see GitHub"
else
  RUN_URL=$(gh run view "$RUN_ID" --json url -q .url)
  open_url "$RUN_URL"
  step "Wait for 'plan', then read its log: only the images should change (web, api, the jobs)."
  step "The run's summary names the images' commit: ${PUBLISHED:0:7}."
  step "Then Review deployments → production → Approve and deploy."
  note "This window follows the run, and goes on when it ends."
  if gh run watch "$RUN_ID" --exit-status --interval 15; then DEPLOYED="succeeded"; else DEPLOYED="failed"; fi
fi
say "The deploy: $DEPLOYED${RUN_URL:+ ($RUN_URL)}."
[[ "$DEPLOYED" == failed ]] && warn "Stage 9 shows what's there. Don't deploy again before reading it."
pause

# ── 9 ─────────────────────────────────────────────────────────────────────
stage "Check the release"
# check_release — ask the app, the API's revisions and the database, print each check, and set
# CHECKS_PASSED, HISTORY, TABLES and READ_FAILED. It changes nothing, so it can run again. A read that
# fails (Azure or Neon not answering) is a failed check, never an exit: under set -e it would end the
# script before the way back is on screen.
check_release() {
  note "Asking the app, the API's revisions and the database (a minute)…"
  WEB_HEALTH="000"
  for _ in $(seq 1 6); do
    WEB_HEALTH=$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 30 "$APP_URL/health" || true)
    [[ "$WEB_HEALTH" == 200 ]] && break
    sleep 5
  done
  READ_FAILED=""
  REVISIONS_READ=true
  REVISIONS=$(toolbox "az rest --method get --url '$ARM$APP/revisions?$API_VERSION' --query 'value[?properties.active].[name, properties.runningState]' -o tsv" | tr '\t\n' ': ') \
    || { REVISIONS=""; REVISIONS_READ=false; READ_FAILED+=" the API's revisions (Azure);"; }
  # The tables first: they answer on an empty database too, so a failure here means Neon didn't answer.
  # The history's own query fails on an empty database (no history table), which isn't a failed read; with
  # tables there, the history table is there too (EF Core makes it first), so a failure is one.
  DATABASE_READ=true
  if TABLES=$(public_tables); then
    if ! HISTORY=$(migrations 2>/dev/null); then
      HISTORY=""
      [[ "$TABLES" == 0 ]] || { DATABASE_READ=false; READ_FAILED+=" the database's migrations (Neon);"; }
    fi
  else
    TABLES="?"; HISTORY=""; DATABASE_READ=false; READ_FAILED+=" the database (Neon);"
  fi
  CHECKS_PASSED=true
  if ! $DATABASE_READ; then
    CHECKS_PASSED=false
    warn "The database's migrations couldn't be read, so what it holds isn't known."
  elif [[ "$HISTORY" == "$CODE_MIGRATIONS" ]]; then
    say "✓ The API migrated the empty database: $HISTORY, and nothing else ($TABLES tables)."
  elif [[ "$HISTORY" == *"$OLD_FIRST"* ]]; then
    CHECKS_PASSED=false
    warn "The database holds the OLD migrations: an old API started on it after it was emptied."
    note "Don't sign in."
  else
    CHECKS_PASSED=false
    warn "The database's migrations: '${HISTORY:-none}', not $CODE_MIGRATIONS. The API hasn't migrated it."
  fi
  if ! $REVISIONS_READ && $DATABASE_READ && [[ "$HISTORY" == "$CODE_MIGRATIONS" && "$WEB_HEALTH" == 200 ]]; then
    # The revisions only confirm what the other two show: the new API migrated, and web reaches it. A failed read
    # here mustn't turn a release that worked into one to undo.
    warn "Azure didn't answer, so the API's revisions weren't read. The migrations and web's /health show it up."
  elif ! $REVISIONS_READ; then
    CHECKS_PASSED=false
    warn "Azure didn't answer, so the API's revisions aren't known."
  elif [[ -n "${REVISIONS// /}" ]]; then say "✓ The API's active revision: $REVISIONS"; else
    CHECKS_PASSED=false
    warn "No revision of the API is active: the deploy made no new one."
    # Only read here: once the database is empty, this script starts no revision. It can't tell from here
    # whether the latest is the old API, which would build the old schema on the empty database.
    LATEST=$(toolbox "az rest --method get --url '$ARM$APP?$API_VERSION' --query '[properties.latestRevisionName, properties.template.containers[0].image]' -o tsv" | tr '\t\n' '  ') \
      || LATEST="(Azure didn't answer)"
    note "The latest revision: $LATEST"
    note "Don't start it by hand: it may be the old API."
  fi
  if [[ "$WEB_HEALTH" == 200 ]]; then say "✓ $APP_URL/health answers 200: web reaches the API."; else
    CHECKS_PASSED=false
    warn "$APP_URL/health answers $WEB_HEALTH, not 200."
  fi
}
while true; do
  check_release
  $CHECKS_PASSED && break
  # A read that failed tells nothing about the release, and looking again changes nothing.
  if [[ -n "$READ_FAILED" ]] && confirm "Couldn't read${READ_FAILED%;}. Look again?"; then
    printf '\n'
    continue
  fi
  # Migrated in full, so the API started and the data is right: what failed is the app answering, and a
  # cold or slow start is the likely cause. Looking again changes nothing.
  if [[ -z "$READ_FAILED" && "$HISTORY" == "$CODE_MIGRATIONS" ]] \
    && confirm "The database is migrated; only the app's checks failed. Look again?"; then
    printf '\n'
    continue
  fi
  # Not released, or not known: what's needed to go back stays on screen, and the script ends here, clearing nothing.
  printf '\n'
  DEPLOY_RUN="${RUN_URL:-GitHub → Actions → deploy, the newest run}"
  ROLLBACK="${ROLLBACK_SHA:-<the newest published commit before #535>}"
  if ! $DATABASE_READ; then
    warn "Not known whether it's released. Send Claude this screen first. The deploy: $DEPLOY_RUN."
    note "What the database holds couldn't be read, and what to do depends on it. In Neon's SQL editor"
    note "(production branch): SELECT \"MigrationId\" FROM \"__EFMigrationsHistory\" ORDER BY 1;"
    OTHERWISE=""
    if [[ "$WEB_HEALTH" == 200 ]]; then
      note "  - It lists $CODE_MIGRATIONS and nothing else: released, as web's /health answered 200. Don't"
      note "    undo it. Do stage 10 by hand: sign in with an address in ADMIN_EMAILS, create the Club and its courts,"
      note "    then send Claude this screen and the Club's name for #535's record."
      OTHERWISE=" otherwise"
    fi
    note "  - It lists $INITIAL$OTHERWISE: the new schema. Restore $BACKUP"
    note "    into a new branch and make it production (docs/runbooks/restore-database.md, section B, then"
    note "    \"Switch the app over\"); that section's deploy is of $ROLLBACK, with skip_backup ticked."
    note "  - Anything else, or no such table: deploy $ROLLBACK (Actions → deploy, image_tag),"
    note "    with skip_backup ticked, then restore $BACKUP (section B)."
  else
    warn "Not released. Send Claude this screen first. The deploy: $DEPLOY_RUN."
    if [[ "${HISTORY%% *}" == "$INITIAL" ]]; then
      note "The database holds the new schema: the API migrated it, in part or in full. The commit before #535"
      note "can't run on it (its first migration would find the tables there), so the way back starts with the data:"
      note "  1. Restore $BACKUP"
      note "     into a new Neon branch, and make that branch production (docs/runbooks/restore-database.md,"
      note "     section B, then \"Switch the app over\")."
      note "  2. That section's deploy is of $ROLLBACK (image_tag),"
      note "     with skip_backup ticked: its backup would dump the database without data, as the newest dump."
      note "     Its API finds its own schema on the restored branch."
    else
      note "The way back, after that:"
      note "  1. Actions → deploy → Run workflow, image_tag $ROLLBACK,"
      note "     with skip_backup ticked: a backup of the emptied database would be the newest dump."
      note "     Its API builds the old schema on the empty database, or finds it there."
      note "  2. Restore $BACKUP"
      note "     (docs/runbooks/restore-database.md, section B)."
    fi
  fi
  exit 1
done
note "The API's /health/ready answers only inside Azure (internal ingress). Its checks are the ones"
note "above: the API is up (it listens only once it has migrated), migrated, and Postgres answers."
pause

# ── 10 ────────────────────────────────────────────────────────────────────
stage "The first Admin, and the Club"
say "Nothing was seeded: no Club, Player or League. The first Admin comes from the"
say "ADMIN_EMAILS secret (ADR-0003)."
open_url "$APP_URL/login"
step "Sign in with an address in ADMIN_EMAILS, from the email it sends."
step "Manage → create the Club, then its courts."
step "Turn on the Club's join link (Manage) when you're ready to invite members."
pause "Press Enter once the Club exists"
read -r USERS CLUBS < <(sql 'SELECT (SELECT count(*) FROM "Users"), (SELECT count(*) FROM "Clubs")')
RECORD="Released #535 on an empty database, $RELEASE_DATE: backup $BACKUP; API stopped (${STOPPED:-already}); emptied at ${EMPTIED_AT}; deploy $DEPLOYED${RUN_URL:+ ($RUN_URL)}; migrations: $CODE_MIGRATIONS; $TABLES tables; web /health 200; then $USERS Users, $CLUBS Clubs."
# ──────────────────────────────────────────────────────────────────────────

# finish clears the screen, so the record comes after it and stays on screen to copy.
finish
say "Production now: $USERS Users, $CLUBS Clubs."
say "The record, for #535:"
printf '\n  %s\n\n' "$RECORD"
note "Paste it in #535, or send it to Claude. In development: docker compose down -v, once, in"
note "each checkout and worktree (README, \"Reset the database\"). This script's work is done."
