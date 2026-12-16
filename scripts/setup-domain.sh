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
# STAGES — one-time setup for the club's own domain: the app's address, over
# https, and sign-in emails sent from it (ADR-0019, issue #19).
#
# Run from the repo root, after scripts/setup-hosting.sh:
#
#   bash scripts/setup-domain.sh
#
# What it needs on this machine: Docker and an authenticated `gh`. Azure
# commands run inside the infra toolbox image, never on the host (ADR-0005).
# It is safe to re-run: values already saved are offered again, and every
# Azure step here can be repeated without harm.
#
# Terraform creates everything; this covers what it can't: the Cloudflare
# token, having Azure check the email DNS records, and binding the https
# certificate. Those happen between two deploys.
#
# UNTESTED END TO END. It was written without access to the Azure or
# Cloudflare accounts. Read each stage before confirming it, and fix the
# script when a command or a dashboard path turns out different.
# ──────────────────────────────────────────────────────────────────────────

TOTAL_STAGES=6
ENV_FILE="infra/.env"

# Deploy secrets go only to the two deploy environments, never to the
# repository (#104, #113): a repository secret is readable by a workflow on
# any branch. scripts/setup-hosting.sh created both environments.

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

# curl from an image, since the host may have none. Pinned by digest; Dependabot
# can't see images named in scripts, so bump it by hand (docs/architecture.md, "Pins").
CURL_IMAGE="curlimages/curl:8.11.1@sha256:c1fe1679c34d9784c1b0d1e5f62ac0a79fca01fb6377cdd33e90473c6f9f9a69"
DEFAULT_DOMAIN="hitsandgiggles.co.uk"
APP_RG="social-tennis"
# Both named in infra/modules/compute/main.tf.
APP_ENVIRONMENT="social-tennis"
WEB_APP="web"

# See scripts/setup-hosting.sh for why each of these is set.
export MSYS_NO_PATHCONV=1
export MSYS2_ARG_CONV_EXCL="*"
export COMPOSE_PROGRESS=plain
export BUILDKIT_PROGRESS=plain
export COMPOSE_BAKE=false

_az() {
  docker compose -f infra/compose.yml run --rm -T --interactive=false \
    -e AZURE_CORE_LOGIN_EXPERIENCE_V2=off infra az "$@" </dev/null
}
az()  { _az "$@"; }
azq() { _az "$@" | tr -d '\r'; }

REPO="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"

banner "Domain setup: the app's address and sign-in emails"

# ── 1. A Cloudflare API token ─────────────────────────────────────────────
stage "A Cloudflare API token for the domain's DNS"
say "Terraform adds the DNS records that point the domain at the app and let"
say "Azure send email as it. It needs a token that can edit that one zone and"
say "nothing else."
open_url "https://dash.cloudflare.com/profile/api-tokens"
step "Create Token → use the 'Edit zone DNS' template."
step "Under Permissions, click '+ Add more' and add: Zone → Zone → Read."
step "  (Terraform finds the zone by name, which DNS Edit alone doesn't allow.)"
step "Zone Resources: Include → Specific zone → your domain."
step "Leave Client IP Address Filtering empty: GitHub's runners deploy from"
step "  changing addresses."
step "Continue to summary → Create Token, and copy the token itself (a long"
step "  string shown once), not its name or id."
ask_secret CLOUDFLARE_API_TOKEN "Paste the Cloudflare API token"
# Not written to infra/.env (#113); a local Terraform run takes it from the
# shell instead (infra/compose.yml).
set_deploy_secret CLOUDFLARE_API_TOKEN "$CLOUDFLARE_API_TOKEN"

# ── 2. The domain ─────────────────────────────────────────────────────────
stage "The domain"
say "Sign-in emails will come from DoNotReply@<domain>, and the app will be"
say "served at https://<address>."
PREVIOUS_EMAIL_DOMAIN="$(_existing TF_VAR_email_domain || true)"
PREVIOUS_APP_DOMAIN="$(_existing TF_VAR_app_domain || true)"
note "Leave either empty for $DEFAULT_DOMAIN."
ask TF_VAR_email_domain "Domain to send email from"
TF_VAR_email_domain="${TF_VAR_email_domain:-$DEFAULT_DOMAIN}"
ask TF_VAR_app_domain "Address for the app (the domain itself, or a subdomain of it)"
TF_VAR_app_domain="${TF_VAR_app_domain:-$TF_VAR_email_domain}"
say "Email from: DoNotReply@$TF_VAR_email_domain"
say "App at:     https://$TF_VAR_app_domain"
open_url "https://dash.cloudflare.com/?to=/:account/$TF_VAR_email_domain/dns/records"
step "Look through the zone's DNS records for two things:"
step "  a TXT record on $TF_VAR_email_domain that starts with v=spf1"
step "  any A, AAAA or CNAME record on $TF_VAR_app_domain"
warn "A domain may have only one SPF record, and Terraform creates it. If"
warn "there is one already from Cloudflare Email Routing alone, delete it"
warn "(if it's locked, unlock it first under Email Routing > Settings):"
warn "Terraform's covers that. If it names any other sender, stop here: that"
warn "has to be merged in infra/modules/email/main.tf first."
warn "Delete any A, AAAA or CNAME record on $TF_VAR_app_domain (registrars"
warn "often add a parking page). Terraform creates its own and would collide."
if ! confirm "No v=spf1 record, and no A/AAAA/CNAME left on $TF_VAR_app_domain?"; then
  exit 1
fi
# Ask Cloudflare the question Terraform will ask, before a deploy does. The
# token goes in through the environment, so it never shows in a process list.
note "Checking the token can see $TF_VAR_email_domain…"
ZONE_ANSWER="$(docker run --rm -e CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_TOKEN" -e ZONE="$TF_VAR_email_domain" \
  --entrypoint sh "$CURL_IMAGE" -c \
  'curl --silent --max-time 30 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "https://api.cloudflare.com/client/v4/zones?name=$ZONE"' \
  </dev/null || true)"
if [[ "$ZONE_ANSWER" != *'"success":true'* ]]; then
  warn "Cloudflare rejected the token:"
  note "  $ZONE_ANSWER"
  warn "'Invalid access token' means the pasted value isn't a live token (a"
  warn "partial copy, the token's id, or the Global API Key), or it lacks"
  warn "Zone → Zone → Read. Create a new token and re-run this wizard."
  exit 1
fi
if [[ "$ZONE_ANSWER" != *"\"name\":\"$TF_VAR_email_domain\""* ]]; then
  warn "The token works, but it can't see a zone named $TF_VAR_email_domain."
  warn "Either the token's Zone Resources name a different zone, or the domain"
  warn "isn't added to this Cloudflare account yet. Fix that and re-run."
  exit 1
fi
printf '  %s✓ the token can see the zone%s\n' "$GREEN" "$RESET"
write_env TF_VAR_email_domain "$TF_VAR_email_domain"
set_var EMAIL_DOMAIN "$TF_VAR_email_domain"
write_env TF_VAR_app_domain "$TF_VAR_app_domain"
set_var APP_DOMAIN "$TF_VAR_app_domain"
# A changed name starts over; an unchanged one keeps what a previous run of
# this wizard finished, so re-running never switches anything off.
if [[ "$TF_VAR_email_domain" != "$PREVIOUS_EMAIL_DOMAIN" ]]; then
  write_env TF_VAR_email_domain_verified false
  set_var EMAIL_DOMAIN_VERIFIED false
fi
if [[ "$TF_VAR_app_domain" != "$PREVIOUS_APP_DOMAIN" ]]; then
  write_env TF_VAR_app_domain_ready false
  set_var APP_DOMAIN_READY false
fi

# ── 3. First deploy: DNS records, mail resources, certificate ─────────────
stage "Deploy once, to create the DNS records and the Azure side"
say "First the toolbox image is rebuilt (it gained an Azure CLI extension)."
docker build --progress plain --tag infra-infra infra </dev/null
if ! azq account show --query id -o tsv >/dev/null 2>&1; then
  say "The toolbox isn't signed in to Azure. A code and a URL are printed."
  step "Open the URL, enter the code, and pick your account."
  az login --use-device-code >/dev/null
fi
note "Registering Microsoft.Communication on the subscription…"
az provider register --namespace Microsoft.Communication --wait --output none
say "Now deploy. This creates the DNS records in Cloudflare, the mail"
say "resources in Azure, and the https certificate. The app keeps its Azure"
say "address and keeps logging sign-in links for the moment."
step "Merge the branch that added this, if it isn't on main yet."
step "On GitHub: Actions → deploy → Run workflow, then approve the apply."
note "The certificate can take several minutes. If the apply fails on it"
note "(the DNS record hadn't spread yet), run the workflow again."
open_url "https://github.com/$REPO/actions/workflows/deploy.yml"
pause "Apply finished successfully?"

# ── 4. Azure verifies the email DNS records ───────────────────────────────
stage "Have Azure verify the domain for email"
EMAIL_SERVICE="$(azq communication email list --resource-group "$APP_RG" --query '[0].name' -o tsv)"
if [[ -z "$EMAIL_SERVICE" ]]; then
  warn "No Email Communication Service in resource group $APP_RG."
  warn "The deploy in the previous stage has to succeed first. Re-run this"
  warn "wizard afterwards; it remembers the values so far."
  exit 1
fi
say "Mail service: $EMAIL_SERVICE"
say "Azure looks up four records: domain ownership, SPF, and two DKIM keys."

_states() {
  azq communication email domain show --resource-group "$APP_RG" \
    --email-service-name "$EMAIL_SERVICE" --domain-name "$TF_VAR_email_domain" \
    --query '[verificationStates.Domain.status, verificationStates.SPF.status, verificationStates.DKIM.status, verificationStates.DKIM2.status]' \
    -o tsv | tr '\n' ' '
}
_verify() {
  az communication email domain initiate-verification --resource-group "$APP_RG" \
    --email-service-name "$EMAIL_SERVICE" --domain-name "$TF_VAR_email_domain" \
    --verification-type "$1" --output none || note "$1: Azure wouldn't start a check just now"
}

# Ownership first: Azure refuses to check the others until the domain is ours.
VERIFIED=""
for attempt in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  read -r S_DOMAIN S_SPF S_DKIM S_DKIM2 <<<"$(_states)" || true
  note "Domain: ${S_DOMAIN:-?}   SPF: ${S_SPF:-?}   DKIM: ${S_DKIM:-?}   DKIM2: ${S_DKIM2:-?}"
  if [[ "$S_DOMAIN $S_SPF $S_DKIM $S_DKIM2" == "Verified Verified Verified Verified" ]]; then
    VERIFIED=yes
    break
  fi
  # Only ask again for a check that isn't running or done.
  if [[ "$S_DOMAIN" != "Verified" ]]; then
    [[ "$S_DOMAIN" == "VerificationInProgress" ]] || _verify Domain
  else
    [[ "$S_SPF"   == "Verified" || "$S_SPF"   == "VerificationInProgress" ]] || _verify SPF
    [[ "$S_DKIM"  == "Verified" || "$S_DKIM"  == "VerificationInProgress" ]] || _verify DKIM
    [[ "$S_DKIM2" == "Verified" || "$S_DKIM2" == "VerificationInProgress" ]] || _verify DKIM2
  fi
  note "Waiting a minute for Azure to look (attempt $attempt of 20)…"
  sleep 60
done
if [[ -z "$VERIFIED" ]]; then
  warn "Not all four verified yet. DNS can take a while to spread."
  warn "Check the records exist in Cloudflare, then re-run this wizard."
  exit 1
fi
printf '  %s✓ all four records verified%s\n' "$GREEN" "$RESET"
write_env TF_VAR_email_domain_verified true
set_var EMAIL_DOMAIN_VERIFIED true
pause

# ── 5. Bind the https certificate ─────────────────────────────────────────
stage "Turn on https for https://$TF_VAR_app_domain"
say "The first deploy had Azure issue a certificate for the hostname."
say "This binds it to the hostname on the web app."
# By resource id, found by the hostname it was issued for: an id is accepted
# as it stands, where a bare name might only be looked up among uploaded
# certificates.
CERTIFICATE="$(azq containerapp env certificate list --resource-group "$APP_RG" \
  --name "$APP_ENVIRONMENT" --managed-certificates-only \
  --query "[?properties.subjectName=='$TF_VAR_app_domain'].id | [0]" -o tsv)"
if [[ -z "$CERTIFICATE" ]]; then
  warn "No managed certificate for $TF_VAR_app_domain in $APP_ENVIRONMENT."
  warn "The first deploy has to finish issuing it. Run the deploy workflow"
  warn "again, then re-run this wizard."
  exit 1
fi
BINDING="$(azq containerapp hostname list --resource-group "$APP_RG" --name "$WEB_APP" \
  --query "[?name=='$TF_VAR_app_domain'].bindingType | [0]" -o tsv)"
if [[ "$BINDING" == "SniEnabled" ]]; then
  note "Already bound."
else
  az containerapp hostname bind --resource-group "$APP_RG" --name "$WEB_APP" \
    --environment "$APP_ENVIRONMENT" --hostname "$TF_VAR_app_domain" \
    --certificate "$CERTIFICATE" --output none
fi
note "Checking https://$TF_VAR_app_domain/login answers (a cold start can take a minute)…"
ANSWERED=""
for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
  if docker run --rm "$CURL_IMAGE" --silent --fail --max-time 30 \
       --output /dev/null "https://$TF_VAR_app_domain/login" </dev/null; then
    ANSWERED=yes
    break
  fi
  sleep 10
done
if [[ -z "$ANSWERED" ]]; then
  warn "https://$TF_VAR_app_domain/login didn't answer with a valid certificate."
  warn "Nothing has been switched over. Check the hostname and certificate on"
  warn "the web app in the Azure portal (Custom domains), then re-run."
  exit 1
fi
printf '  %s✓ https works at %s%s\n' "$GREEN" "$TF_VAR_app_domain" "$RESET"
write_env TF_VAR_app_domain_ready true
set_var APP_DOMAIN_READY true
pause

# ── 6. Second deploy: switch over ─────────────────────────────────────────
stage "Deploy again, to switch the app over"
say "This deploy makes https://$TF_VAR_app_domain the app's own address (in"
say "redirects and in the emailed link) and has the API send real email."
step "On GitHub: Actions → deploy → Run workflow, then approve the apply."
open_url "https://github.com/$REPO/actions/workflows/deploy.yml"
pause "Apply finished successfully?"

finish
say "Next:"
step "Open https://$TF_VAR_app_domain, ask for a sign-in link, and check it arrives."
say  "    If it doesn't, the API's log says why:"
say  "    docker compose -f infra/compose.yml run --rm infra \\"
say  "      az containerapp logs show --name api --resource-group $APP_RG --tail 50"
note "Everyone signed in at the old address signs in again: a session cookie"
note "belongs to the address it was set on. The old address keeps working."
note "Azure limits a newly verified domain to a small number of emails per"
note "hour and day. That is plenty for a club; the limits are raised through"
note "an Azure support request if it ever isn't."
