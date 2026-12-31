#!/usr/bin/env bash
# Run from the repository root. See README.md, "Launcher checks".
set -euo pipefail
if [[ $EUID == 0 ]]; then
  exec runuser -u nobody -- bash "$0"
fi
# Remote Control reads the kit defaults independently of the terminal flags.
defaults=$(sed '/^[[:space:]]*\[/,$d' .sbx/kits/codex-setup/config.toml)
grep -Fxq 'approval_policy = "never"' <<< "$defaults"
grep -Fxq 'sandbox_mode = "danger-full-access"' <<< "$defaults"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME=$tmp PATH="$tmp:$PATH" LOG=$tmp/calls
mkdir -p "$HOME/.local/bin" "$tmp/checkout with spaces"
cp sandbox.sh "$tmp/"
cd "$tmp"

# Record the host commands. An unexpected operation should fail the test.
cat > sbx <<'FAKE'
#!/usr/bin/env bash
echo "$*" >> "$LOG"
case "$1 $2" in
  'version ') echo "${SBX_VERSION:-v0.57.0}" ;;
  'ls ') echo "${EXISTING:-}" ;;
  'secret ls') echo "(global) $4 present" ;;
  'create --name'|'run -d') ;;
  'exec '*) case "$*" in
    *'sandbox-kits'*) ;;
    *'claude update') ;;
    *'test -x /usr/local/bin/project-codex'*) [[ -z "$PLAIN" ]] ;;
    *'login status')
      if [[ -n "$STATUS_ERROR" ]]; then echo 'sandbox unavailable' >&2; exit 125; fi
      if [[ ! -f signed-in ]]; then echo 'Not logged in' >&2; exit 1; fi
      echo 'Logged in using ChatGPT' >&2 ;;
    *'login --device-auth') if [[ -z "$UNSAVED" ]]; then touch signed-in; fi ;;
    *'app-server daemon version')
      if [[ -n "$NO_SOCKET" ]]; then exit 1; fi
      if [[ -n "$SLOW" && ! -f ready ]]; then touch ready; exit 1; fi ;;
    *'remote-control start') [[ -z "$START_FAILS" ]] ;;
    *' project-codex --yolo') ;;
    *) exit 2 ;;
  esac ;;
  *) exit 2 ;;
esac
FAKE
# No remote or project files are needed for the --any-kits path.
printf '#!/bin/sh\nexit 0\n' > git
printf '#!/bin/sh\nexit 0\n' > sleep
chmod +x sbx git sleep
export BUILDX_BUILDER=test
script -qec './sandbox.sh --workspace . --agent codex --any-kits' /dev/null
grep -q '^create --name social-tennis-codex .*codex-standalone .*codex-setup shell ' calls
grep -q 'login --device-auth' calls
grep -q 'project-codex remote-control start' calls
grep -q '^exec -it social-tennis-codex project-codex --yolo$' calls
if grep -q 'secret ls --service openai' calls; then exit 1; fi

if grep -q sandbox-kits calls; then exit 1; fi
printf '#!/bin/sh\nif [ "$1" = rev-parse ]; then printf "%%040d\\n" 1; fi\n' > git
./sandbox.sh --agent codex --no-attach --workspace .
grep -q 'sandbox-kits.*sh codex .*codex-setup' calls

# Reproduce the first detached run and restart on the same workspace.
rm signed-in
: > calls
SLOW=yes script -qec './sandbox.sh --agent codex --any-kits --no-attach --workspace "checkout with spaces"' /dev/null
grep -q 'login --device-auth' calls
[[ $(grep -c 'login status' calls) == 2 ]]
[[ $(grep -c 'app-server daemon version' calls) == 2 ]]
if grep -Eq '^exec -it .* project-codex( --yolo)?$' calls; then exit 1; fi
export EXISTING='social-tennis-codex shell stopped'
: > calls
./sandbox.sh --agent codex --no-create --no-attach --workspace "checkout with spaces"
grep -q 'app-server daemon version' calls
if grep -q 'device-auth' calls; then exit 1; fi
: > calls
if STATUS_ERROR=yes script -qec './sandbox.sh --agent codex --no-attach' /dev/null; then exit 1; fi
if grep -q 'device-auth' calls; then exit 1; fi
if NO_SOCKET=yes ./sandbox.sh --agent codex --no-attach > output; then exit 1; fi
if grep -q 'To pair' output; then exit 1; fi
rm signed-in
: > calls
if UNSAVED=yes script -qec './sandbox.sh --agent codex --no-attach' /dev/null; then exit 1; fi
if grep -q 'remote-control start' calls; then exit 1; fi
touch signed-in

export EXISTING='custom shell running'
boot=(./sandbox.sh --workspace . --name custom --no-create --no-attach)
: > calls
"${boot[@]}"
grep -q '^exec custom project-codex remote-control start$' calls
if grep -Eq 'device-auth|^create |^exec -it' calls; then exit 1; fi
: > calls
"${boot[@]}" --no-remote-control
if grep -q 'remote-control start' calls; then exit 1; fi
if grep -q 'login status' calls; then exit 1; fi
: > calls
START_FAILS=yes ./sandbox.sh --workspace . --name custom > output
grep -q '^exec -it custom project-codex --yolo$' calls
if grep -q 'To pair' output; then exit 1; fi
if START_FAILS=yes "${boot[@]}"; then exit 1; fi
if PLAIN=yes "${boot[@]}"; then exit 1; fi
if "${boot[@]}" --agent claude; then exit 1; fi
# The installed copy has no checkout. It must select the same agent on boot.
printf '#!/bin/sh\necho yes\n' > loginctl
printf '#!/bin/sh\nexit 0\n' > systemctl
chmod +x loginctl systemctl
export XDG_RUNTIME_DIR=$tmp USER=nobody
./sandbox.sh --workspace . --name custom --install-service
grep -q '^ExecStart=.* --no-attach --no-create --agent codex$' "$HOME/.config/systemd/user/sbx-custom.service"
rm signed-in
: > calls
if "${boot[@]}" </dev/null; then exit 1; fi
if grep -Eq 'device-auth|remote-control start' calls; then exit 1; fi

# Old built-in sandboxes cannot be converted in place. Never remove them.
: > calls
if EXISTING='custom codex running' "${boot[@]}"; then exit 1; fi
if grep -Eq '^(rm|run|exec|create|secret) ' calls; then exit 1; fi
if ./sandbox.sh --agent codex-shell; then exit 1; fi
if ./sandbox.sh --set-secret openai </dev/null; then exit 1; fi

# A paired sandbox keeps its name, workspace and login on the new launcher.
touch signed-in
: > calls
EXISTING='social-tennis-codex-shell shell running' ./sandbox.sh --agent codex --workspace . --name social-tennis-codex-shell --no-create --no-attach
grep -q '^exec social-tennis-codex-shell project-codex remote-control start$' calls
if grep -Eq 'device-auth|^create |openai' calls; then exit 1; fi
: > calls
EXISTING='custom claude running' "${boot[@]}" --no-remote-control
grep -q 'exec custom claude update' calls

# An sbx without the security fixes starts nothing; the first with them does.
: > calls
if SBX_VERSION=v0.54.1 "${boot[@]}"; then exit 1; fi
if grep -Eq '^(rm|run|exec|create|secret) ' calls; then exit 1; fi
EXISTING='custom claude running' SBX_VERSION=v0.55.0 "${boot[@]}" --no-remote-control

cat > "$HOME/.local/bin/codex" <<'FAKE'
#!/bin/sh
test -z "${OPENAI_API_KEY+x}" && test "$PWD" = "$WORKSPACE_DIR" &&
  test "$1" = remote-control && test "$2" = pair
FAKE
chmod +x "$HOME/.local/bin/codex"
OPENAI_API_KEY=placeholder WORKSPACE_DIR="$tmp/checkout with spaces" \
  /project/.sbx/kits/codex-standalone/project-codex remote-control pair
echo "Codex launcher checks passed"
