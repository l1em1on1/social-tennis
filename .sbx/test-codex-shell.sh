#!/usr/bin/env bash
# Run from the repository root. See README.md, "Launcher checks".
set -euo pipefail
if [[ $EUID == 0 ]]; then
  exec runuser -u nobody -- bash "$0"
fi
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
  'version ') echo v0.57.0 ;;
  'ls ') echo "${EXISTING:-}" ;;
  'secret ls') echo "(global) $4 present" ;;
  'create --name'|'run -d') ;;
  'exec '*) case "$*" in
    *'codex login status 2>&1') echo 'API key configured' ;;
    *'claude update') ;;
    *'test -x /usr/local/bin/project-codex'*) [[ -z "$PLAIN" ]] ;;
    *'login status') [[ -f signed-in ]] && echo 'Logged in using ChatGPT' ;;
    *'login --device-auth') touch signed-in ;;
    *'remote-control start') [[ -z "$START_FAILS" ]] ;;
    *' project-codex') ;;
    *) exit 2 ;;
  esac ;;
  *) exit 2 ;;
esac
FAKE
# No remote or project files are needed for the --any-kits path.
printf '#!/bin/sh\nexit 0\n' > git
chmod +x sbx git
export BUILDX_BUILDER=test
script -qec './sandbox.sh --workspace . --agent codex-shell --any-kits' /dev/null
grep -q '^create --name social-tennis-codex-shell .*codex-standalone .*codex-setup shell ' calls
grep -q 'login --device-auth' calls
grep -q 'project-codex remote-control start' calls
grep -q '^exec -it social-tennis-codex-shell project-codex$' calls
if grep -q 'secret ls --service openai' calls; then exit 1; fi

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
grep -q '^exec -it custom project-codex$' calls
if grep -q 'To pair' output; then exit 1; fi
if START_FAILS=yes "${boot[@]}"; then exit 1; fi
if PLAIN=yes "${boot[@]}"; then exit 1; fi
if "${boot[@]}" --agent codex; then exit 1; fi
# The installed copy has no checkout. It must select the same agent on boot.
printf '#!/bin/sh\necho yes\n' > loginctl
printf '#!/bin/sh\nexit 0\n' > systemctl
chmod +x loginctl systemctl
export XDG_RUNTIME_DIR=$tmp USER=nobody
./sandbox.sh --workspace . --name custom --install-service
grep -q '^ExecStart=.* --no-attach --no-create --agent codex-shell$' "$HOME/.config/systemd/user/sbx-custom.service"
rm signed-in
: > calls
if "${boot[@]}" </dev/null; then exit 1; fi
if grep -Eq 'device-auth|remote-control start' calls; then exit 1; fi

# Existing agent kits keep their own credential and startup behavior.
: > calls
EXISTING='custom codex running' "${boot[@]}"
grep -q 'secret ls --service openai' calls
if grep -q 'remote-control start' calls; then exit 1; fi
: > calls
EXISTING='custom claude running' "${boot[@]}" --no-remote-control
grep -q 'exec custom claude update' calls

cat > "$HOME/.local/bin/codex" <<'FAKE'
#!/bin/sh
test -z "${OPENAI_API_KEY+x}" && test "$PWD" = "$WORKSPACE_DIR" &&
  test "$1" = remote-control && test "$2" = pair
FAKE
chmod +x "$HOME/.local/bin/codex"
OPENAI_API_KEY=placeholder WORKSPACE_DIR="$tmp/checkout with spaces" \
  /project/.sbx/kits/codex-standalone/project-codex remote-control pair
echo "Codex shell launcher checks passed"
