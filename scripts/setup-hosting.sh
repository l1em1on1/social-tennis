#!/usr/bin/env bash
#
# A wizard — walks a human through a manual procedure step by step.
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
# STAGES — the one-time setup for hosting the PoC (ADR-0019, issue #26).
#
# Run from the repo root:   bash scripts/setup-hosting.sh
#
# What it needs on this machine: Docker and an authenticated `gh`. Azure
# commands run inside the infra toolbox image, never on the host (ADR-0005).
# It is safe to re-run: every step either reuses what exists or asks first.
#
# UNTESTED END TO END. It was written without access to an Azure or Neon
# account. Read each stage before confirming it, and fix the script when a
# command or a dashboard path turns out different.
# ──────────────────────────────────────────────────────────────────────────

ENV_FILE="infra/.env"

# What to run (#111):
#   (nothing)    the whole setup, for a new subscription;
#   identities   only the two deploy identities, for a setup made before
#                plan and apply had one each: adds, takes nothing away;
#   tighten      once a deploy has worked with both, takes back the old
#                identity's wider rights, and swaps in a Neon key for the
#                one project.
MODE="${1:-all}"
case "$MODE" in
  all) TOTAL_STAGES=10 ;;
  identities) TOTAL_STAGES=2 ;;
  tighten) TOTAL_STAGES=3 ;;
  *) printf 'Usage: bash scripts/setup-hosting.sh [identities|tighten]\n' >&2; exit 2 ;;
esac

# Deploy secrets go only to the two deploy environments, never to the
# repository (#104, #113): a repository secret is readable by a workflow on
# any branch. The environments exist only after stage 8, so the secret stages
# queue their values and stage 8 sets them.
# Two plain arrays, not an associative one: macOS ships bash 3.2.
QUEUED_NAMES=()
QUEUED_VALUES=()
queue_deploy_secret() { QUEUED_NAMES+=("$1"); QUEUED_VALUES+=("$2"); }

# set_deploy_secret NAME VALUE — set NAME in production-plan and production.
set_deploy_secret() {
  local name="$1" value="$2" environment
  for environment in production-plan production; do
    if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1 \
       && printf '%s' "$value" | gh secret set "$name" --env "$environment" >/dev/null 2>&1; then
      WRITTEN_SECRET+=("$name ($environment)")
      printf '  %s✓ set%s GitHub secret %s in %s\n' "$GREEN" "$RESET" "$name" "$environment"
    else
      SKIPPED+=("GitHub secret $name in $environment (set it: gh secret set $name --env $environment)")
      warn "skipped GitHub secret $name in $environment"
    fi
  done
  # A copy at repository level, left by a setup from before #113, stays
  # readable by workflows on any branch. Say so; deleting it is left to you.
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1 \
     && gh secret list --json name --jq '.[].name' 2>/dev/null | grep -qx "$name"; then
    SKIPPED+=("repository-level GitHub secret $name is still there (delete it: gh secret delete $name)")
    warn "$name is also a repository secret, readable by workflows on any branch: gh secret delete $name"
  fi
}

# Git Bash on Windows rewrites arguments that look like Unix paths, which
# would turn an Azure scope such as /subscriptions/<id> into a Windows path.
export MSYS_NO_PATHCONV=1
export MSYS2_ARG_CONV_EXCL="*"

# Compose draws its build and start-up progress on a Windows console, and
# Git Bash's terminal isn't one: that is the "failed to get console: The
# handle is invalid" error. Plain progress output needs no console.
export COMPOSE_PROGRESS=plain
export BUILDKIT_PROGRESS=plain
# Newer Compose hands image builds to `docker buildx bake`, which asks for the
# console itself and ignores the two settings above. Build the classic way.
export COMPOSE_BAKE=false

# Azure CLI, in the toolbox container.
#   -T, --interactive=false, </dev/null: no pseudo-terminal and no attached
#       stdin. Nothing here reads input, and attaching either is another way
#       to hit the console error above.
#   AZURE_CORE_LOGIN_EXPERIENCE_V2=off: `az login` would otherwise stop at an
#       interactive subscription picker, which can't work without a terminal.
_az() {
  docker compose -f infra/compose.yml run --rm -T --interactive=false \
    -e AZURE_CORE_LOGIN_EXPERIENCE_V2=off infra az "$@" </dev/null
}
az()  { _az "$@"; }
azq() { _az "$@" | tr -d '\r'; }

REPO="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
STATE_RG="social-tennis-tfstate"
# Two identities (#111): plan's only reads; apply's changes the app's resource
# group and nothing else. APP_NAME is apply's: it keeps the name and client id
# a setup from before #111 gave the one identity.
APP_NAME="social-tennis-github"
PLAN_APP_NAME="social-tennis-github-plan"
# The resource group Terraform manages (infra/main.tf) and its region
# (infra/variables.tf's default). Apply's rights stop at it, so this creates it.
APP_RG="social-tennis"
APP_REGION="uksouth"
PLAN_ROLE="social-tennis plan"

case "$MODE" in
  all) banner "Hosting setup: Azure Container Apps + Neon" ;;
  identities) banner "Hosting setup: the two deploy identities (#111)" ;;
  tighten) banner "Hosting setup: take back the old identity's rights (#111)" ;;
esac

# ── Sign the toolbox in (every mode) ──────────────────────────────────────
sign_in() {
stage "Sign in to Azure from the toolbox"
say "First the infra image is built (a minute or two the first time)."
# Plain `docker build`, tagged with the name Compose gives this service's
# image, so the Compose commands below find it and never build anything.
docker build --progress plain --tag infra-infra infra </dev/null
say "Now a code and a URL are printed."
step "Open the URL, enter the code, and pick the account from stage 1."
# The code and URL are printed on stderr, so they still show.
az login --use-device-code >/dev/null
ARM_SUBSCRIPTION_ID="$(azq account show --query id -o tsv)"
ARM_TENANT_ID="$(azq account show --query tenantId -o tsv)"
say "Subscription: $ARM_SUBSCRIPTION_ID"
say "Tenant:       $ARM_TENANT_ID"
if ! confirm "Is that the subscription to deploy into?"; then
  warn "Pick another with: docker compose -f infra/compose.yml run --rm infra az account set --subscription <id>"
  exit 1
fi
write_env ARM_SUBSCRIPTION_ID "$ARM_SUBSCRIPTION_ID"
write_env ARM_TENANT_ID "$ARM_TENANT_ID"
set_var AZURE_SUBSCRIPTION_ID "$ARM_SUBSCRIPTION_ID"
set_var AZURE_TENANT_ID "$ARM_TENANT_ID"
}

# ── The deploy identities (all, identities) ───────────────────────────────
# ensure_app NAME ENVIRONMENT — the app registration NAME, with its service
# principal and a federated credential for ENVIRONMENT only. Sets APP_ID and
# SP_ID.
ensure_app() {
  APP_ID="$(azq ad app list --display-name "$1" --query '[0].appId' -o tsv)"
  if [[ -z "$APP_ID" ]]; then
    APP_ID="$(azq ad app create --display-name "$1" --query appId -o tsv)"
    az ad sp create --id "$APP_ID" --output none
  fi
  az ad app federated-credential create --id "$APP_ID" --parameters \
    "{\"name\":\"github-$2\",\"issuer\":\"https://token.actions.githubusercontent.com\",\"subject\":\"repo:$REPO:environment:$2\",\"audiences\":[\"api://AzureADTokenExchange\"]}" \
    --output none 2>/dev/null || note "$1 already trusts $2"
  SP_ID="$(azq ad sp show --id "$APP_ID" --query id -o tsv)"
}

# grant PRINCIPAL ROLE SCOPE — a role assignment, retried while a new
# identity or custom role is still reaching every Azure region.
grant() {
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if az role assignment create --assignee-object-id "$1" --assignee-principal-type ServicePrincipal \
         --role "$2" --scope "$3" --output none 2>/dev/null; then
      printf '  %s✓ granted%s %s\n' "$GREEN" "$RESET" "$2"
      return
    fi
    sleep 15
  done
  SKIPPED+=("role $2 on $3 (grant it: az role assignment create --assignee-object-id $1 --assignee-principal-type ServicePrincipal --role \"$2\" --scope $3)")
  warn "couldn't grant $2: see the summary"
}

identities() {
  stage "Azure identities for GitHub Actions"
  say "The deploy workflow signs in to Azure with a short-lived token GitHub"
  say "issues per run (OIDC). No password or key is stored anywhere. Two"
  say "identities, each trusted from one GitHub environment of $REPO (#111):"
  say "  $PLAN_APP_NAME  production-plan: reads, to show what would change"
  say "  $APP_NAME       production, after your approval: changes the app's"
  say "                       resource group, $APP_RG, and nothing outside it"
  note "Both can read the whole subscription (Reader): Terraform lists the Log Analytics"
  note "workspaces there. Use a subscription that holds nothing else you care about."
  if confirm "Create or update both, and grant them access?"; then
    local subscription="/subscriptions/$ARM_SUBSCRIPTION_ID"
    local group="$subscription/resourceGroups/$APP_RG"
    TFSTATE_STORAGE_ACCOUNT="${TFSTATE_STORAGE_ACCOUNT:-$(_existing TFSTATE_STORAGE_ACCOUNT || true)}"
    local state_container
    state_container="$(azq storage account show --name "$TFSTATE_STORAGE_ACCOUNT" --resource-group "$STATE_RG" --query id -o tsv)/blobServices/default/containers/tfstate"
    # Apply can't create a resource group outside its own: so this does, and
    # Terraform adopts it with an import block (infra/main.tf).
    az group create --name "$APP_RG" --location "$APP_REGION" --output none

    # azurerm reads a container app's or job's secrets, and the mail
    # service's keys, along with the resource: Reader alone can't plan.
    local definition="{\"Name\":\"$PLAN_ROLE\",\"Description\":\"Lets Terraform plan read the app's secrets, which azurerm reads with its resources (#111).\",\"Actions\":[\"Microsoft.App/containerApps/listSecrets/action\",\"Microsoft.App/jobs/listSecrets/action\",\"Microsoft.Communication/CommunicationServices/ListKeys/action\"],\"NotActions\":[],\"AssignableScopes\":[\"$group\"]}"
    # --scope: a role assignable only in the group isn't listed at the subscription.
    if [[ -z "$(azq role definition list --custom-role-only true --name "$PLAN_ROLE" --scope "$group" --query '[0].id' -o tsv)" ]]; then
      az role definition create --role-definition "$definition" --output none
    else
      az role definition update --role-definition "$definition" --output none
    fi

    ensure_app "$PLAN_APP_NAME" production-plan
    local plan_client="$APP_ID"
    grant "$SP_ID" Reader "$subscription"
    grant "$SP_ID" "$PLAN_ROLE" "$group"
    # Plan runs with -lock=false, so it only reads the state.
    grant "$SP_ID" "Storage Blob Data Reader" "$state_container"

    ensure_app "$APP_NAME" production
    grant "$SP_ID" Reader "$subscription"
    grant "$SP_ID" Contributor "$group"
    grant "$SP_ID" "Storage Blob Data Contributor" "$state_container"

    set_var AZURE_PLAN_CLIENT_ID "$plan_client"
    set_var AZURE_CLIENT_ID "$APP_ID"
  else
    warn "Skipped. The deploy workflow can't reach Azure without them."
  fi
}

# ── Take back the old identity's rights (tighten) ─────────────────────────
tighten() {
  stage "Take back the old identity's wider rights"
  say "Before #111, $APP_NAME was trusted from production-plan too, and had"
  say "Contributor on the whole subscription. Do this only once a deploy has"
  say "worked with the two identities: plan as $PLAN_APP_NAME, apply as $APP_NAME."
  if confirm "Take them back now?"; then
    local client sp subscription="/subscriptions/$ARM_SUBSCRIPTION_ID"
    TFSTATE_STORAGE_ACCOUNT="${TFSTATE_STORAGE_ACCOUNT:-$(_existing TFSTATE_STORAGE_ACCOUNT || true)}"
    client="$(azq ad app list --display-name "$APP_NAME" --query '[0].appId' -o tsv)"
    sp="$(azq ad sp show --id "$client" --query id -o tsv)"
    az ad app federated-credential delete --id "$client" --federated-credential-id github-production-plan \
      --output none 2>/dev/null || note "$APP_NAME isn't trusted from production-plan"
    az role assignment delete --assignee "$sp" --role Contributor --scope "$subscription" \
      --output none 2>/dev/null || note "no Contributor on the subscription"
    az role assignment delete --assignee "$sp" --role "Storage Blob Data Contributor" \
      --scope "$(azq storage account show --name "$TFSTATE_STORAGE_ACCOUNT" --resource-group "$STATE_RG" --query id -o tsv)" \
      --output none 2>/dev/null || note "no blob role on the whole state account"
    say "What $APP_NAME holds now:"
    azq role assignment list --assignee "$sp" --all --query '[].[roleDefinitionName, scope]' -o tsv | sed 's/^/    /'
  else
    warn "Skipped: $APP_NAME keeps Contributor on the whole subscription."
  fi
}

# ── A Neon key for the one project (tighten) ──────────────────────────────
neon_project_key() {
  stage "A Neon key for this project only"
  say "Neon has no read-only key. One scoped to the app's project can't create"
  say "or delete projects (owner, 2026-11-28). It goes to both environments."
  open_url "https://console.neon.tech"
  step "Open the organisation's settings → API keys, and create a project-scoped key"
  step "for the project $APP_RG. Copy it: Neon shows it once."
  ask_secret NEON_API_KEY "Paste the project's API key (Enter skips)"
  if [[ -n "$NEON_API_KEY" ]]; then
    set_deploy_secret NEON_API_KEY "$NEON_API_KEY"
    note "Once a deploy has planned with it, revoke the organisation key in the console."
  else
    warn "Skipped: the deploy keeps the organisation key."
  fi
}

if [[ "$MODE" == all ]]; then
# ── 1. Azure subscription ─────────────────────────────────────────────────
stage "An Azure subscription"
say "The app runs inside Azure's free monthly grant, but Azure still wants a"
say "card on file to open a subscription."
open_url "https://azure.microsoft.com/free"
step "Create an account, or sign in to one you have."
step "Make sure it has a subscription (Pay-As-You-Go or the free trial)."
pause "Subscription ready?"

fi

sign_in

if [[ "$MODE" == all ]]; then
# ── 3. Terraform state storage ────────────────────────────────────────────
stage "Storage for the Terraform state"
say "One small storage account holds Terraform's record of what exists."
say "It is the only part of this setup that costs anything (pennies a month)."
TFSTATE_STORAGE_ACCOUNT="$(_existing TFSTATE_STORAGE_ACCOUNT || true)"
if [[ -z "$TFSTATE_STORAGE_ACCOUNT" ]]; then
  # Storage account names are global, lower-case alphanumerics, 3-24 long.
  TFSTATE_STORAGE_ACCOUNT="sttfstate$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')"
fi
say "Resource group:  $STATE_RG"
say "Storage account: $TFSTATE_STORAGE_ACCOUNT"
if confirm "Create them (skips anything that already exists)?"; then
  # A new subscription has no resource providers registered, and Azure
  # reports that, misleadingly, as "SubscriptionNotFound". Register the ones
  # this setup and the Terraform need: ManagedIdentity for the backup job's
  # identity (#137). Each can take a minute or two.
  for namespace in Microsoft.Storage Microsoft.App Microsoft.OperationalInsights Microsoft.Consumption Microsoft.ManagedIdentity; do
    note "Registering $namespace…"
    az provider register --namespace "$namespace" --wait --output none
  done
  az group create --name "$STATE_RG" --location uksouth --output none
  az storage account create --name "$TFSTATE_STORAGE_ACCOUNT" --resource-group "$STATE_RG" \
    --location uksouth --sku Standard_LRS --min-tls-version TLS1_2 \
    --allow-blob-public-access false --allow-shared-key-access false --output none
  # Terraform reaches the state with Entra ID (use_azuread_auth), never a key,
  # so shared keys are off. Versioning and soft delete make a bad apply or a
  # deleted blob recoverable for 30 days (#113).
  az storage account blob-service-properties update --account-name "$TFSTATE_STORAGE_ACCOUNT" \
    --resource-group "$STATE_RG" --enable-versioning true \
    --enable-delete-retention true --delete-retention-days 30 \
    --enable-container-delete-retention true --container-delete-retention-days 30 --output none
  STATE_ACCOUNT_ID="$(azq storage account show --name "$TFSTATE_STORAGE_ACCOUNT" --resource-group "$STATE_RG" --query id -o tsv)"
  ME="$(azq ad signed-in-user show --query id -o tsv)"
  # Terraform reads and writes the state with your identity, not an account key.
  az role assignment create --assignee-object-id "$ME" --assignee-principal-type User \
    --role "Storage Blob Data Contributor" --scope "$STATE_ACCOUNT_ID" --output none
  note "Waiting for the role to take effect before creating the container…"
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if az storage container create --name tfstate --account-name "$TFSTATE_STORAGE_ACCOUNT" \
         --auth-mode login --output none 2>/dev/null; then break; fi
    sleep 15
  done
  write_env TFSTATE_RESOURCE_GROUP "$STATE_RG"
  write_env TFSTATE_STORAGE_ACCOUNT "$TFSTATE_STORAGE_ACCOUNT"
  set_var TFSTATE_RESOURCE_GROUP "$STATE_RG"
  set_var TFSTATE_STORAGE_ACCOUNT "$TFSTATE_STORAGE_ACCOUNT"
  # Terraform writes an empty state the first time it meets a container with
  # none, even with -lock=false, and plan's identity can only read (#111). So
  # write it now, as you: init does, through the same path.
  note "Writing Terraform's empty state (a minute: it fetches the providers)…"
  if docker compose -f infra/compose.yml run --rm -T --interactive=false infra sh ./init.sh -input=false \
       </dev/null >/dev/null; then
    printf '  %s✓ wrote%s the empty state\n' "$GREEN" "$RESET"
  else
    SKIPPED+=("Terraform's empty state (write it: docker compose -f infra/compose.yml run --rm infra sh ./init.sh)")
    warn "couldn't write the empty state: the first plan can't run until it exists"
  fi
else
  warn "Skipped. Terraform can't initialise until this exists."
fi

# ── 4. Neon account and API key ───────────────────────────────────────────
stage "A Neon account and API key"
say "Neon hosts the Postgres database on its free plan. No card needed."
open_url "https://console.neon.tech"
step "Sign up or sign in. Don't create a project: Terraform does that."
step "Open your account settings and find 'API keys'."
step "Create a key and copy it. Neon shows it once."
ask_secret NEON_API_KEY "Paste the Neon API key"
# Not written to infra/.env (#113): a key on disk in the repo tree is one any
# tool working in the repo can read. A local Terraform run takes it from the
# shell instead (infra/compose.yml).
queue_deploy_secret NEON_API_KEY "$NEON_API_KEY"

# ── 5. Neon organisation id ───────────────────────────────────────────────
stage "Your Neon organisation id"
say "Terraform creates the project inside a named organisation, so it can't"
say "land in the wrong one."
step "In the Neon console, open the organisation's settings."
step "Copy the Organization ID. It starts with 'org-'."
ask TF_VAR_neon_org_id "Neon organisation id"
write_env TF_VAR_neon_org_id "$TF_VAR_neon_org_id"
set_var NEON_ORG_ID "$TF_VAR_neon_org_id"

# ── 6. Where the cost alert goes ──────────────────────────────────────────
stage "Email for the cost alert"
say "Azure emails this address if the app's resources are on course to cost"
say "more than about 5 a month in your billing currency."
ask TF_VAR_alert_email "Email address"
write_env TF_VAR_alert_email "$TF_VAR_alert_email"
queue_deploy_secret ALERT_EMAIL "$TF_VAR_alert_email"

# ── Who is an Admin of the app ────────────────────────────────────────────
stage "Admin of the app"
say "Whoever signs in to the app with this address is an Admin: they see the"
say "Manage tab and approve people asking to join the club. Several addresses"
say "can be given, separated by commas. Change it later with:"
say "  gh secret set ADMIN_EMAILS --env production-plan"
say "  gh secret set ADMIN_EMAILS --env production"
ask TF_VAR_admin_emails "Admin email address(es)"
write_env TF_VAR_admin_emails "$TF_VAR_admin_emails"
queue_deploy_secret ADMIN_EMAILS "$TF_VAR_admin_emails"

# ── Where members send data requests ──────────────────────────────────────
stage "Contact for privacy requests"
say "The privacy notice (#51) tells members to email this address to see,"
say "correct or delete their data, so it is shown publicly. Change it later with:"
say "  gh variable set PRIVACY_CONTACT_EMAIL --body <address>"
ask TF_VAR_privacy_contact_email "Email address for data requests"
write_env TF_VAR_privacy_contact_email "$TF_VAR_privacy_contact_email"
set_var PRIVACY_CONTACT_EMAIL "$TF_VAR_privacy_contact_email"

fi

if [[ "$MODE" != tighten ]]; then
  identities
fi

if [[ "$MODE" == tighten ]]; then
  tighten
  neon_project_key
fi

if [[ "$MODE" == all ]]; then
# ── 8. The two GitHub environments ────────────────────────────────────────
stage "GitHub environments"
say "production-plan: deploys only from main, no approval."
say "production:      deploys only from main, and waits for your approval."
if confirm "Create or update both environments on $REPO?"; then
  MY_ID="$(gh api user --jq .id)"
  gh api --method PUT "repos/$REPO/environments/production-plan" --input - >/dev/null <<JSON
{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}
JSON
  gh api --method PUT "repos/$REPO/environments/production" --input - >/dev/null <<JSON
{"reviewers":[{"type":"User","id":$MY_ID}],"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}
JSON
  for environment in production-plan production; do
    gh api --method POST "repos/$REPO/environments/$environment/deployment-branch-policies" \
      -f name=main -f type=branch >/dev/null 2>&1 || note "$environment already limited to main"
  done
  # Guarded: under `set -u`, bash before 4.4 calls an empty array unbound.
  if (( ${#QUEUED_NAMES[@]} )); then
    for i in "${!QUEUED_NAMES[@]}"; do
      set_deploy_secret "${QUEUED_NAMES[$i]}" "${QUEUED_VALUES[$i]}"
    done
  fi
else
  warn "Skipped. The deploy workflow needs both environments, and its secrets"
  warn "go into them: re-run this wizard to set them."
fi

fi

finish
case "$MODE" in
  identities)
    say "Next (#111):"
    step "Merge the PR that splits plan and apply, then deploy: the plan should"
    say  "    show only the images. Then run: bash scripts/setup-hosting.sh tighten"
    exit 0
    ;;
  tighten)
    say "Next: deploy once more, to check apply works inside $APP_RG alone."
    exit 0
    ;;
esac
say "Next:"
step "Check Terraform can see everything:"
say  "    docker compose -f infra/compose.yml run --rm infra sh ./init.sh"
step "The next merge to main publishes the images. After the first one, make"
say  "    both packages public so Azure can pull them: on github.com open your"
say  "    profile → Packages → social-tennis-web (then -api) → Package settings"
say  "    → Change visibility → Public."
step "Then deploy: Actions → deploy → Run workflow."
step "After the first deploy, take a Neon key for the one project:"
say  "    bash scripts/setup-hosting.sh tighten"
