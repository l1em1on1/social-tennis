#!/usr/bin/env bash
#
# sandbox.sh — create the project's Docker Sandbox if it doesn't exist, then run it.
# Runs on the HOST. Needs `sbx` 0.51 or later. Options: see usage() or --help.
#
set -euo pipefail
# A relative --workspace is from where the script was called.
CALLER_DIR=$PWD
cd "$(dirname "${BASH_SOURCE[0]}")"

# Keep each launcher mode in its own sandbox by default.
AGENT=claude
CLAUDE_NAME=social-tennis
CODEX_NAME=social-tennis-codex
SHELL_NAME=social-tennis-codex-shell
# v3 kits (#175): sbx 0.51 made the built-in `claude` agent a v3 kit, and an
# agent's kits must all be one format. The toolchain kit replaces the custom
# template of the v2 setup. These are for any agent; the agent's own
# <agent>-setup kit is added below (.sbx/README.md). Names of directories in
# .sbx/kits.
KITS=(toolchain context7 github nuget rtk)
SBX_MIN_VERSION=0.51.0
# The Buildx builder sbx builds the kits with (see "sandbox" below).
KIT_BUILDER=sbx-kit-builder

# Only the built-in Codex agent needs the host OpenAI secret.
SECRETS=(github context7)
ALL_SECRETS=(github context7 openai)

usage() {
  local services; services=$(printf ' | %s' "${ALL_SECRETS[@]}"); services=${services:3}
  cat <<USAGE
Usage: ./sandbox.sh [--agent claude|codex|codex-shell] [--name NAME] [--workspace DIR]
                    [--any-kits] [--debug] [--no-attach] [--no-create]
                    [--no-remote-control] [--install-service]
                    [--set-secret SERVICE] [--help]

Create the agent's Docker Sandbox ("$CLAUDE_NAME" for Claude Code,
"$CODEX_NAME" for Codex, "$SHELL_NAME" for standalone Codex) if it doesn't exist, and start it
detached, so it keeps running after this terminal closes or you log out.
For Claude Code, update it, start a Remote Control server in it (sessions
on demand from claude.ai/code or the Claude app), then attach with Remote
Control on. For Codex, turn on its Remote Control (pair a device with
\`codex remote-control pair\` in the sandbox), then attach. Runs on the
host; needs sbx $SBX_MIN_VERSION
or later.

Options:
  --agent AGENT         the agent a new sandbox runs: claude (default), codex
                        (host OAuth or API key), or codex-shell (standalone
                        Codex with ChatGPT credentials stored in the sandbox).
                        An existing sandbox keeps its agent. Selecting a
                        different agent for the same name fails.
  --name NAME           use the sandbox NAME instead of the agent's default,
                        e.g. to create a new one beside an existing sandbox
  --workspace DIR       the checkout the sandbox mounts, when it isn't this
                        script's own: run the script from a clone the sandbox
                        doesn't mount, and name the agent's checkout here
                        (.sbx/README.md, "Two clones"). Used when creating the
                        sandbox, and where the Remote Control server starts
  --any-kits            create from this checkout's kits even where they aren't
                        origin/main's, e.g. to try a changed kit
  --debug               create with sbx's debug output (\`sbx -D\`): each kit
                        install hook's output, and the startup log
  --no-attach           start everything, then exit instead of attaching
  --no-create           start an existing sandbox only, and fail if there is
                        none: creating is the one step that reads the
                        checkout (the boot service runs with this)
  --install-service     Linux with systemd: start the sandbox at boot, with
                        no login, then exit. Copies this script to
                        ~/.local/share/sbx-NAME/, outside the checkout, and
                        writes a user unit that runs the copy with
                        --no-attach --no-create and the workspace, plus any
                        --no-remote-control or --debug given here, and turns
                        on lingering. Run it again after this script changes
                        on main
  --no-remote-control   no Remote Control: for Claude Code, no server, attach
                        without it, and leave sbx's claude.remoteControl
                        setting as it is; for Codex, don't start its daemon
  --set-secret SERVICE  replace one stored secret, then exit
                        (SERVICE: $services; openai offers the
                        ChatGPT sign-in or an API key)
  -h, --help            show this help, then exit

Missing secrets are asked for on any run; stored ones are only replaced by
--set-secret. Kits attach at creation only: after changing one under
.sbx/kits, run \`sbx rm NAME\` and then this script again.
USAGE
}

# secret_label SERVICE — the prompt for a secret; fails on an unknown service.
secret_label() {
  case "$1" in
    # Built-in `github` service, used by the `github` kit (gh + git push over
    # HTTPS). A PAT of the l1em1on1-claude account, a write collaborator on
    # this repo only — see .sbx/README.md for the scopes.
    github)   echo "GitHub PAT of the l1em1on1-claude account" ;;
    # Bound to the context7 kit's `service: context7` credential. Store the
    # raw key: the kit's `format: Bearer %s` adds the prefix.
    context7) echo "Context7 API key (ctx7sk-...)" ;;
    # sbx's built-in `openai` service, which the codex kit's credential uses:
    # a ChatGPT sign-in (--oauth) or an API key (store_secret below).
    openai)   echo "OpenAI API key (sk-...)" ;;
    "") echo "--set-secret needs a service: ${ALL_SECRETS[*]}" >&2; return 2 ;;
    *)  echo "unknown secret: $1 (expected: ${ALL_SECRETS[*]})" >&2; return 2 ;;
  esac
}

NAME=""
AGENT_GIVEN=false
REMOTE_CONTROL=true
ATTACH=true
INSTALL_SERVICE=false
CREATE=true
ANY_KITS=false
SBX_FLAGS=()
SET_SECRET=""
WORKSPACE=""
WORKSPACE_GIVEN=false
while (($#)); do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --agent)
      AGENT=${2:-}
      AGENT_GIVEN=true
      [[ "$AGENT" == claude || "$AGENT" == codex || "$AGENT" == codex-shell ]] ||
        { echo "--agent needs claude, codex or codex-shell" >&2; exit 2; }
      shift ;;
    --name)
      NAME=${2:-}
      [[ -n "$NAME" ]] || { echo "--name needs a sandbox name" >&2; exit 2; }
      shift ;;
    --workspace)
      # Not empty: bash before 5.3 takes `cd ""` as staying where it is, which
      # would be the caller's own clone.
      [[ -n "${2:-}" ]] || { echo "--workspace needs a directory" >&2; exit 2; }
      WORKSPACE_GIVEN=true
      # CDPATH cleared: it would look elsewhere, and print what it finds.
      WORKSPACE=$(cd "$CALLER_DIR" && CDPATH='' cd -- "$2" 2>/dev/null && pwd) ||
        { echo "--workspace needs a directory: $2" >&2; exit 2; }
      shift ;;
    --no-remote-control) REMOTE_CONTROL=false ;;
    --no-attach) ATTACH=false ;;
    --no-create) CREATE=false ;;
    --any-kits) ANY_KITS=true ;;
    --install-service) INSTALL_SERVICE=true ;;
    --debug) SBX_FLAGS=(-D) ;;
    --set-secret)
      SET_SECRET=${2:-}
      secret_label "$SET_SECRET" >/dev/null || exit 2
      shift ;;
    *) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

case "$AGENT" in
  claude) NAME=${NAME:-$CLAUDE_NAME} ;;
  codex) NAME=${NAME:-$CODEX_NAME} ;;
  codex-shell) NAME=${NAME:-$SHELL_NAME} ;;
esac

# A sandbox keeps the agent it was created with, so an existing one's agent
# wins: without --agent, the script takes it, so `--name social-tennis-codex`
# alone, and the commands it prints, run Codex's steps, not Claude Code's.
# An --agent that differs is refused, since it more likely names the wrong
# sandbox than asks for another agent. `sbx ls` has an AGENT column after the
# name; a row without a known agent there leaves the agent as it is.
# https://docs.docker.com/ai/sandboxes/get-started/ ("sbx ls")
existing_agent=$(sbx ls 2>/dev/null | awk -v n="$NAME" '$1 == n { print $2; exit }' || true)
case "$existing_agent" in
  *shell*) existing_agent=codex-shell ;;
  *codex*) existing_agent=codex ;;
  *claude*) existing_agent=claude ;;
  *) existing_agent="" ;;
esac
if [[ -n "$existing_agent" && "$existing_agent" != "$AGENT" ]]; then
  $AGENT_GIVEN && {
    echo "The sandbox $NAME runs $existing_agent, not $AGENT. Run it without --agent (or with --agent $existing_agent), or give --name for a $AGENT sandbox." >&2
    exit 2
  }
  AGENT=$existing_agent
fi

# The agent's own setup kit (plugins, MCP servers, RTK's hook). Remote
# Control is each agent's own: Claude Code's server loop, or Codex's daemon
# (see "Remote Control" below).
agent_kit=$AGENT
case "$AGENT" in
  claude) KITS+=(claude-setup) ;;
  codex) KITS+=(codex-setup); SECRETS+=(openai) ;;
  codex-shell)
    agent_kit=shell
    KITS+=(codex-standalone codex-setup)
    ;;
esac
# --agent in the commands this script prints and the unit it writes, only
# where it isn't the default, so a Claude sandbox's stay as they were.
agent_flag=""
[[ "$AGENT" == claude ]] || agent_flag=" --agent $AGENT"

# The checkout the sandbox mounts: this script's own unless --workspace names
# another (.sbx/README.md, "Two clones").
WORKSPACE=${WORKSPACE:-$PWD}
# Where --install-service puts the copy the boot service runs: outside the
# checkout, which the sandbox can write (.sbx/README.md, "At boot"), and
# the unit that runs it.
INSTALL_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/sbx-$NAME"
UNIT="sbx-$NAME.service"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"

# --- sbx version: v3 kits need 0.51 ------------------------------------------
# An older sbx reads the kits' schemaVersion "3" as unknown and refuses them.
# If the version can't be read, the script goes on and sbx has the last word.
sbx_version=$(sbx version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1 || true)
if [[ -z "$sbx_version" ]]; then
  echo "warning: could not read sbx's version; the kits need $SBX_MIN_VERSION or later" >&2
elif [[ "$(printf '%s\n' "$SBX_MIN_VERSION" "$sbx_version" | sort -V | head -n 1)" != "$SBX_MIN_VERSION" ]]; then
  echo "sbx $sbx_version is too old: the kits are v3, which needs sbx $SBX_MIN_VERSION or later." >&2
  exit 1
fi

# --- secrets: stored globally in sbx, so they survive rebuilds -------------
# Global is sbx's default for secrets since v0.38.0; `-g` is deprecated (#173).
# Exact match on the SCOPE and SERVICE columns (SCOPE SERVICE SECRET): a plain
# grep also matches the "No secrets found for ... service "<name>"" message,
# and without `-g` the list includes secrets scoped to one sandbox.
have_secret() {
  sbx secret ls --service "$1" 2>/dev/null |
    awk -v n="$1" '$1 == "(global)" && $2 == n { found=1 } END { exit !found }'
}

# store_secret SERVICE — ask for a secret (hidden) and store it under SERVICE,
# replacing any stored one. Piped on stdin, so it never sits in a shell
# profile, history, or process args. An empty answer aborts before anything
# stored is removed.
store_secret() {
  local service=$1 label value how
  label=$(secret_label "$service")
  # Codex signs in to OpenAI with a ChatGPT plan or an API key. sbx runs the
  # ChatGPT sign-in itself, in the host's browser, and keeps the tokens on the
  # host; the proxy injects them, as it does a key. A value piped in is a key.
  # https://docs.docker.com/ai/sandboxes/agents/codex/#authentication
  if [[ "$service" == openai && -t 0 ]]; then
    read -rp "OpenAI sign-in for Codex: [c] your ChatGPT plan, in the browser, or [k] an API key? " how
    case "$how" in
      c|C)
        # The sign-in returns to http://localhost:1455 on this host. On a
        # remote server, a browser elsewhere reaches it through a tunnel.
        echo "On a remote server, first forward the sign-in's port from your own machine: ssh -N -L 1455:127.0.0.1:1455 <user>@<server>"
        # No `sbx secret rm` first: --force overwrites a stored entry when the
        # new one is written (Docker: "Run sandboxes in CI"). The docs don't
        # say whether an abandoned --oauth sign-in writes anything; .sbx/
        # README.md, "Signing in", says how to check.
        # https://docs.docker.com/ai/sandboxes/workflows/automation/
        sbx secret set openai --oauth --force
        return ;;
      k|K) ;;
      *) echo "Answer c or k." >&2; exit 1 ;;
    esac
  fi
  # A value piped in without a final newline still counts (read says EOF);
  # an empty one is refused below, with its message.
  read -rsp "${label}: " value || true; echo
  [[ -n "$value" ]] || { echo "${label} is required." >&2; exit 1; }
  have_secret "$service" && sbx secret rm "$service" -f
  printf '%s' "$value" | sbx secret set "$service"
}

if [[ -n "$SET_SECRET" ]]; then
  store_secret "$SET_SECRET"
  echo "Stored $SET_SECRET."
  exit 0
fi

# Run without --workspace, the script mounts its own checkout. If that's the
# one the sandbox has, the host is running a script and git config the
# sandbox can change: say so, and go on (owner's decision, 2026-12-13).
$WORKSPACE_GIVEN ||
  echo "warning: no --workspace, so this uses the checkout it's in ($WORKSPACE) as the sandbox's. If the sandbox mounts this checkout, run the script from your own clone instead, with --workspace $(printf '%q' "$WORKSPACE") (.sbx/README.md, \"Two clones\")." >&2

# Missing at boot, say, there is no one to ask. --set-secret, above, also
# takes a value piped in. Codex's OpenAI sign-in only warns there: without it
# Codex asks for a sign-in itself, and the other secrets are what the kits need.
for s in "${SECRETS[@]}"; do
  have_secret "$s" && continue
  if [[ ! -t 0 ]]; then
    [[ "$s" == openai ]] &&
      { echo "warning: no openai secret is stored, so Codex will ask to sign in: run ./sandbox.sh --set-secret openai" >&2; continue; }
    echo "No ${s} secret is stored, and there is no terminal to ask for it: run ./sandbox.sh --set-secret ${s}" >&2; exit 1
  fi
  store_secret "$s"
done

# kit_trees REV — the git trees of this agent's kits at REV, in KITS' order,
# "none" for one REV lacks. .claude/hooks/sandbox-check.sh computes the same
# from the kit names in the record below, so the two must agree.
kit_trees() {
  local k t out=""
  for k in "${KITS[@]}"; do
    t=$(git rev-parse -q --verify "$1:.sbx/kits/$k") || t=none
    out+="${out:+ }$t"
  done
  printf '%s\n' "$out"
}

# Exact match on the name column: `grep -w` would also match claude-$NAME.
sandbox_exists() {
  sbx ls 2>/dev/null | awk -v n="$NAME" '$1 == n { found=1 } END { exit !found }'
}
# The command that runs this script by hand for the same sandbox and workspace.
by_hand="./sandbox.sh$agent_flag --name $NAME --workspace $(printf '%q' "$WORKSPACE")"

# --- boot service: start at boot, with no login (#180) ---------------------
# A systemd user unit that runs this script with --no-attach at boot, plus
# the selected agent, --no-remote-control and --debug when they are given here. sbx starts its
# daemon on demand, so after a boot the daemon is in the unit's cgroup: a
# oneshot with RemainAfterExit is left running after the script exits.
# That daemon runs every sandbox on the host, not only $NAME. So the unit sets
# KillMode=process: stopping it runs ExecStop (`sbx stop $NAME`) and kills
# nothing else, and neither does a failed start before its retry. The default,
# control-group, would kill the daemon and every other sandbox with it.
# Moving the daemon out with `systemd-run --scope` was tried and rejected: at
# shutdown the scope can stop before ExecStop runs, so `sbx stop` finds no
# daemon.
# The unit runs a copy of this script installed outside the checkout, with
# --no-create: the sandbox can write the checkout, so nothing the host runs
# unattended comes from it. The copy is this file as it is now, so
# a changed script reaches the boot service only when it's installed again;
# a run from the checkout warns when the two differ (below).
# Lingering starts the user's systemd at boot without a login, and keeps it
# running after logout. The secrets are asked for above, in this terminal:
# the service has none to answer with. Restart=on-failure is valid for a
# oneshot (systemd rejects only always and on-success there).
if $INSTALL_SERVICE; then
  command -v systemctl >/dev/null 2>&1 ||
    { echo "--install-service needs systemd (Linux)" >&2; exit 1; }
  [[ $EUID -ne 0 ]] ||
    { echo "--install-service sets up your own user's service: run it as yourself, not as root or with sudo" >&2; exit 1; }
  # The unit only starts a sandbox (--no-create), so there has to be one.
  sandbox_exists ||
    { echo "There is no sandbox $NAME yet, and the boot service only starts one: create it first with $by_hand, then install." >&2; exit 1; }
  # In unit files % starts a specifier, so a literal one is %%.
  esc() { printf '%s' "${1//%/%%}"; }
  # The options that change what a run does hold at boot too.
  svc_flags=$agent_flag
  $REMOTE_CONTROL || svc_flags+=" --no-remote-control"
  ((${#SBX_FLAGS[@]} == 0)) || svc_flags+=" --debug"
  description="Docker Sandbox $NAME ($AGENT), detached"
  $REMOTE_CONTROL && description+=", with a Remote Control server"
  installed="$INSTALL_DIR/sandbox.sh"
  mkdir -p "$UNIT_DIR" "$INSTALL_DIR"
  # A new file moved over the old one, never rewritten in place: bash reads a
  # script as it runs it, so a start still running the copy keeps the old one.
  [[ sandbox.sh -ef "$installed" ]] ||
    { cp sandbox.sh "$installed.new" && mv -f "$installed.new" "$installed"; }
  cat > "$UNIT_DIR/$UNIT" <<UNIT
# Written by sandbox.sh --install-service (#180). Undo (stops $NAME only):
#   systemctl --user disable --now $UNIT && rm "$UNIT_DIR/$UNIT" && rm -r "$INSTALL_DIR"
[Unit]
Description=$description
Documentation=https://github.com/l1em1on1/social-tennis/blob/main/.sbx/README.md

[Service]
Type=oneshot
RemainAfterExit=yes
# The sbx daemon this starts runs every sandbox, so a stop kills at most the
# script, if it is still running: ExecStop stops $NAME, and the daemon and
# other sandboxes run on.
KillMode=process
# Through bash, so the script's file mode doesn't matter. The copy installed
# outside the checkout, which only starts the sandbox.
ExecStart="$(esc "$(command -v bash)")" "$(esc "$installed")" --name "$(esc "$NAME")" --workspace "$(esc "$WORKSPACE")" --no-attach --no-create$svc_flags
ExecStop="$(esc "$(command -v sbx)")" stop "$(esc "$NAME")"
# Starting the sandbox (and updating Claude Code), on a network that may still
# be coming up at boot.
TimeoutStartSec=20min
Restart=on-failure
RestartSec=30

[Install]
WantedBy=default.target
UNIT
  # Only when it's off: enabling needs polkit's consent even when it is
  # already on, and a host may give that only to an admin (sudo).
  if [[ "$(loginctl show-user "$USER" -p Linger --value 2>/dev/null)" != yes ]]; then
    loginctl enable-linger "$USER" ||
      echo "warning: could not turn on lingering; without it the sandbox starts at your first login, not at boot. Run: sudo loginctl enable-linger $USER" >&2
  fi
  # systemctl --user reaches the user's systemd over $XDG_RUNTIME_DIR/bus,
  # which a login session sets. A shell without one (su, some SSH or tmux
  # setups) fails with "Failed to connect to user scope bus". Lingering has
  # just started that systemd, so point at its runtime directory and give it
  # a few seconds to open the bus.
  if [[ -z "${XDG_RUNTIME_DIR:-}" ]]; then
    XDG_RUNTIME_DIR="/run/user/$(id -u)"
    export XDG_RUNTIME_DIR
    for _ in {1..20}; do [[ -S "$XDG_RUNTIME_DIR/bus" ]] && break; sleep 0.5; done
  fi
  [[ -n "${DBUS_SESSION_BUS_ADDRESS:-}" ]] ||
    export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
  systemctl --user daemon-reload
  systemctl --user enable --now "$UNIT"
  echo "Installed $UNIT_DIR/$UNIT: $NAME starts at boot, with no login, from the copy in $INSTALL_DIR."
  echo "Logs: journalctl --user -u $UNIT. Undo: systemctl --user disable --now $UNIT (stops $NAME only)"
  exit 0
fi

# A run by hand says when the boot service needs installing again: its unit
# runs a script from a checkout (one written before the installed copy), or
# its copy is another version, as after a pull. The command it gives keeps the
# unit's workspace and options, so updating changes nothing else.
unit_file="$UNIT_DIR/$UNIT"
if [[ -f "$unit_file" ]]; then
  unit_workspace=$(sed -n 's/.* --workspace "\([^"]*\)".*/\1/p' "$unit_file" | head -n 1)
  # A unit from before --workspace ran the mounted checkout's own script.
  [[ -n "$unit_workspace" ]] ||
    unit_workspace=$(sed -n 's/^ExecStart="[^"]*" "\(.*\)\/sandbox\.sh" .*/\1/p' "$unit_file" | head -n 1)
  # The unit file writes % as %%.
  unit_workspace=${unit_workspace//%%/%}
  again="./sandbox.sh$agent_flag --name $NAME --workspace $(printf '%q' "${unit_workspace:-$WORKSPACE}") --install-service"
  grep -q -- ' --no-remote-control' "$unit_file" && again+=" --no-remote-control"
  grep -q -- ' --debug' "$unit_file" && again+=" --debug"
  from_clone="from your own clone on an up-to-date main (.sbx/README.md, \"Two clones\"): $again"
  if ! grep -qF -- "\"${INSTALL_DIR//%/%%}/sandbox.sh\"" "$unit_file"; then
    echo "warning: the boot service runs a script from a checkout, not an installed copy. Install it again, $from_clone" >&2
  elif ! cmp -s sandbox.sh "$INSTALL_DIR/sandbox.sh"; then
    echo "warning: the boot service runs another version of this script ($INSTALL_DIR/sandbox.sh). To update it, $from_clone" >&2
  fi
fi

# --- sandbox: create if missing, then run ---------------------------------
# sbx builds the local kits itself at creation (the toolchain kit's image takes
# a few minutes the first time), so there is no template to build here.
if ! sandbox_exists; then
  $CREATE ||
    { echo "There is no sandbox $NAME, and --no-create doesn't make one: create it by hand, from your own clone, with $by_hand" >&2; exit 1; }
  # sbx builds the kits from this checkout, whatever branch it is on, and a
  # sandbox keeps the ones it was created with. An old branch's would leave it
  # without what main's settings rely on.
  # Only this agent's kits count: a change to the other agent's setup kit
  # leaves this sandbox as main's.
  kits=$(kit_trees HEAD)
  [[ -z "$(git status --porcelain -- "${KITS[@]/#/.sbx/kits/}")" ]] || kits=uncommitted
  git fetch --quiet origin main ||
    echo "warning: could not fetch origin/main; comparing the kits with the last one fetched" >&2
  if ! $ANY_KITS && [[ "$kits" != "$(kit_trees origin/main)" ]]; then
    echo "This checkout's kits aren't origin/main's. Update it (git switch main && git pull), or pass --any-kits to create from it anyway." >&2
    exit 1
  fi

  # sbx builds the kits that have image content with the host's
  # Docker Buildx, exporting OCI images. Buildx's default `docker` driver can't
  # with Docker's classic image store ("OCI exporter is not supported for the
  # docker driver"), so a docker-container builder is created once and used,
  # unless the caller picked a builder (BUILDX_BUILDER, or SBX_KIT_BUILDER).
  # Without Docker, sbx builds in a builder sandbox of its own.
  # https://github.com/docker/sandbox-kit-spec#readme, "The local loop"
  if [[ -z "${BUILDX_BUILDER:-}${SBX_KIT_BUILDER:-}" ]] && command -v docker >/dev/null 2>&1; then
    if docker buildx inspect "$KIT_BUILDER" >/dev/null 2>&1 ||
       docker buildx create --name "$KIT_BUILDER" --driver docker-container --bootstrap >/dev/null; then
      export BUILDX_BUILDER=$KIT_BUILDER
    else
      echo "warning: could not create the $KIT_BUILDER Buildx builder; sbx picks its own" >&2
    fi
  fi
  kit_args=(); for k in "${KITS[@]}"; do kit_args+=(--kit "./.sbx/kits/$k"); done
  # The agent is sbx's built-in kit of that name.
  # https://docs.docker.com/ai/sandboxes/agents/codex/
  sbx ${SBX_FLAGS[@]+"${SBX_FLAGS[@]}"} create --name "$NAME" "${kit_args[@]}" "$agent_kit" "$WORKSPACE"
  # One made from other kits on purpose was never main's to fall behind.
  $ANY_KITS || created_from=$kits
fi

# --- Remote Control: drive the session from claude.ai/code or the phone -----
# sbx keeps Remote Control's credentials on the host, and its proxy hands them
# to a sandbox only while this host-wide setting is on. With it off,
# /remote-control inside the sandbox registers a session that never connects.
# It needs no kit and no extra egress: Remote Control talks to
# api.anthropic.com, which the claude agent is already allowed. A failure
# (e.g. an sbx too old to know the setting) only warns, so it never blocks
# attaching.
# https://docs.docker.com/ai/sandboxes/agents/claude-code/#remote-control
if $REMOTE_CONTROL && [[ "$AGENT" == claude && "$(sbx settings get claude.remoteControl 2>/dev/null)" != true ]]; then
  sbx settings set claude.remoteControl true ||
    echo "warning: could not turn on sbx's claude.remoteControl; Remote Control will not connect" >&2
fi

# --- keep running: detached, so no session has to stay open (#179) ----------
# A sandbox started by `sbx create` "stops automatically when no sessions keep
# it running"; a detached one "keeps running until you stop it with sbx stop
# or remove it with sbx rm" (https://docs.docker.com/ai/sandboxes/usage/).
# `run -d` on an existing sandbox switches it to detached mode for good, and
# `sbx run --name` still attaches to it.
sbx run -d --name "$NAME" >/dev/null

# For .claude/hooks/sandbox-check.sh, which warns once main's kits move on:
# the agent, its kits' names, and their trees (kit_trees), a line each. It is
# a Claude Code hook, so Codex has nothing to read the record.
if [[ -n "${created_from:-}" && "$AGENT" == claude ]]; then
  sbx exec "$NAME" sh -c 'printf "%s\n" "$1" "$2" "$3" > "$HOME/.claude/sandbox-kits"' sh "$AGENT" "${KITS[*]}" "$created_from" ||
    echo "warning: could not record the kits in $NAME; it won't say when they're out of date" >&2
fi

# -it only from a terminal, so --no-attach also works from a script.
exec_tty=(); [[ -t 0 && -t 1 ]] && exec_tty=(-it)

# Update Claude Code on every run: the sandbox otherwise stays at the version
# the claude kit's image carried when it was created. The kit installs it in
# the agent's ~/.local/bin, which `claude update` can write. A failed update
# (e.g. offline) only warns, so it never blocks attaching. Codex stays at the
# codex kit's version until the sandbox is created again.
if [[ "$AGENT" == claude ]]; then
  sbx exec ${exec_tty[@]+"${exec_tty[@]}"} "$NAME" claude update ||
    echo "warning: claude update failed; continuing with the installed version" >&2
fi

# --- Remote Control server: sessions on demand, with nothing attached (#179) -
# `claude remote-control` is Claude Code's server mode: no local session, and
# claude.ai/code or the Claude app starts sessions in the repo on demand. It
# runs in a tmux session inside the sandbox, started through `sbx exec`, so it
# and the sessions it starts have the sandbox's whole environment (the commit
# identity, the GH_TOKEN sentinel). A kit startup hook would see only the
# variables it lists. It needs a claude.ai sign-in in the sandbox (/login in
# an attached session); until then it exits, and the loop retries every 30 s.
# A sandbox stop ends it, and the next run of this script starts it again.
# Watch it with
#   sbx exec -it <name> tmux attach -t remote-control   (detach: Ctrl-b d)
#
# The first start in a new sandbox asks "Enable Remote Control? (y/n)" and
# waits. Nobody sees that in a detached pane, or at boot, and until it is
# answered the server is not on the phone's list. So the loop answers y
# itself: running this script with Remote Control on is the consent. For the
# first 2 minutes of each start (the question comes within seconds), a
# watcher types y, then Enter as a separate key, but only when the pane's
# last line is exactly that question. Claude Code keeps the answer in the
# sandbox's ~/.claude.json, so it comes back only after `sbx rm`. If the
# wording changes, nothing is typed and the server waits as before: answer
# it in the tmux session.
RC_SESSION=remote-control
# sbx sets WORKSPACE_DIR to the workspace path; the fallback is the one this
# script created it with.
rc_loop="cd \"\${WORKSPACE_DIR:-$WORKSPACE}\" || exit 1
export PATH=\"\$HOME/.local/bin:\$PATH\"
while :; do
  (n=0; while [ \$n -lt 120 ] && sleep 1; do
    n=\$((n + 1))
    tmux capture-pane -p -t \"\$TMUX_PANE\" | grep -v '^[[:space:]]*\$' | tail -n 1 |
      grep -q '^Enable Remote Control? (y/n) *\$' || continue
    tmux send-keys -t \"\$TMUX_PANE\" y; sleep 1; tmux send-keys -t \"\$TMUX_PANE\" Enter
    break
  done) &
  answer=\$!
  claude remote-control --name $(printf '%q' "$NAME") --spawn same-dir --permission-mode bypassPermissions
  status=\$?
  kill \$answer 2>/dev/null
  echo \"claude remote-control stopped (exit \$status); retrying in 30 s. If it said you are not signed in, run /login in an attached session.\"
  sleep 30
done"
# Another start can create the session between the check and new-session,
# which then fails with "duplicate session" while the server runs. So after a
# failure, warn (with tmux's error) only if there is still no session.
if $REMOTE_CONTROL && [[ "$AGENT" == claude ]] && ! sbx exec "$NAME" tmux has-session -t "$RC_SESSION" 2>/dev/null; then
  if ! rc_err=$(sbx exec "$NAME" tmux new-session -d -s "$RC_SESSION" "$rc_loop" 2>&1) &&
     ! sbx exec "$NAME" tmux has-session -t "$RC_SESSION" 2>/dev/null; then
    echo "warning: could not start the Remote Control server; claude.ai sessions need an attached one" >&2
    [[ -z "$rc_err" ]] || printf '%s\n' "$rc_err" >&2
  fi
fi

# Only a confirmed signed-out profile should trigger a device login. An
# sbx error or an unfamiliar status must not replace an existing login.
ensure_chatgpt_login() {
  local message status=0
  message=$(sbx exec "$NAME" project-codex login status 2>&1) || status=$?
  if [[ $status == 0 && "$message" == *"Logged in using ChatGPT"* ]]; then
    return 0
  fi
  if [[ $status != 1 || "$message" != *"Not logged in"* ]]; then
    echo "Could not confirm the ChatGPT login. Check: sbx exec $NAME project-codex login status" >&2
    return 1
  fi
  if [[ ! -t 0 || ! -t 1 ]]; then
    echo "ChatGPT sign-in required. Run $by_hand in a terminal, then retry." >&2
    return 1
  fi
  sbx exec -it "$NAME" project-codex login --device-auth
  # Confirm another process can read the saved login before starting the daemon.
  if ! message=$(sbx exec "$NAME" project-codex login status 2>&1) ||
     [[ "$message" != *"Logged in using ChatGPT"* ]]; then
    echo "Device login finished but the ChatGPT login could not be verified in $NAME." >&2
    return 1
  fi
}

# The CLI version alone says nothing about the socket used by pairing.
# Query the running app-server before suggesting a pairing command.
start_shell_remote_control() {
  local attempt
  sbx exec "$NAME" project-codex remote-control start || return 1
  for attempt in 1 2 3 4 5; do
    if sbx exec "$NAME" project-codex app-server daemon version >/dev/null 2>&1; then
      return 0
    fi
    if [[ $attempt != 5 ]]; then sleep 1; fi
  done
  echo "Codex started but its local daemon did not respond in $NAME." >&2
  return 1
}

# A plain shell reports the same agent in sbx ls. Don't sign in to a
# pre-existing shell that lacks the project's standalone kit.
if [[ "$AGENT" == codex-shell ]] && { $REMOTE_CONTROL || $ATTACH; }; then
  sbx exec "$NAME" sh -c 'test -x /usr/local/bin/project-codex' ||
    { echo "$NAME lacks the standalone Codex kit. Create a new sandbox with --name." >&2; exit 1; }
  ensure_chatgpt_login
  if $REMOTE_CONTROL; then
    if start_shell_remote_control; then
      echo "To pair a device: sbx exec -it $NAME project-codex remote-control pair"
    else
      echo "warning: Remote Control failed. Retry with sbx exec $NAME project-codex remote-control start" >&2
      # Let systemd retry a detached start. Interactive users can still work locally.
      $ATTACH || exit 1
    fi
  fi
fi

# Codex's Remote Control is its app-server daemon: `codex remote-control start`
# turns it on, saves that, and starts the daemon if it isn't running, so a
# second run (or the boot service) only makes sure it's up. A device pairs
# with a short-lived code from `codex remote-control pair`.
# https://github.com/openai/codex/blob/main/codex-rs/app-server-daemon/README.md
if $REMOTE_CONTROL && [[ "$AGENT" == codex ]]; then
  # The proxy can present an API key even with host OAuth. The daemon needs ChatGPT login to pair (#588).
  if sbx exec "$NAME" sh -c 'PATH="$HOME/.local/bin:$PATH" codex login status 2>&1' | grep -qi 'API key'; then
    echo "warning: Skipping Remote Control. Codex in $NAME reports API key mode even when the host uses ChatGPT OAuth. See .sbx/README.md (Remote Control) and #588." >&2
  elif sbx exec "$NAME" sh -c 'PATH="$HOME/.local/bin:$PATH" codex remote-control start'; then
    # start can exit successfully while the daemon is still connecting.
    echo "Once connected, pair a device with: sbx exec -it $NAME codex remote-control pair"
  else
    echo "warning: could not start Codex Remote Control; try sbx exec -it $NAME codex remote-control start" >&2
  fi
fi

$ATTACH || { echo "$NAME is running detached. Attach with ./sandbox.sh$agent_flag --name $NAME, stop with sbx stop $NAME."; exit 0; }

# Arguments after `--` go to the agent: here, Claude Code. sbx keeps its own default flags
# (--dangerously-skip-permissions) when the first one is itself a flag.
if $REMOTE_CONTROL && [[ "$AGENT" == claude ]]; then
  exec sbx run --name "$NAME" -- --remote-control
elif [[ "$AGENT" == codex-shell ]]; then
  exec sbx exec -it "$NAME" project-codex
fi
exec sbx run --name "$NAME"
