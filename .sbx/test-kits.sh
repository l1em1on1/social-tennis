#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp" CLAUDE_CONFIG_DIR="$tmp/.claude"
mkdir -p "$CLAUDE_CONFIG_DIR" "$tmp/repo/.sbx/kits/example"
cp .claude/hooks/sandbox-check.sh "$tmp/hook"
cp .sbx/check-kits.sh "$tmp/repo/.sbx"
cd "$tmp/repo"
record=$CLAUDE_CONFIG_DIR/sandbox-kits
check() {
  local actual=0 output
  output=$(bash .sbx/check-kits.sh "${@:3}" 2>&1) || actual=$?
  [[ $actual == "$1" && $output == "$2"* && $output != *sensitive* ]] || exit 1
}
git init -q -b main
git remote add origin .
check 2 Unknown
echo one > .sbx/kits/example/file
git add -f .sbx
commit() { git -c user.email=a@example.org -c user.name=Fixture commit -qam change; }
commit
kit=$(git rev-parse HEAD:.sbx/kits/example)
printf '%s\n' "$(git rev-parse HEAD:.sbx/kits)" > "$record"
check 2 Unknown
git update-ref refs/remotes/origin/main HEAD
check 0 Recorded
echo sensitive > .sbx/kits/example/file
for agent in claude codex; do
  printf '%s\n' "$agent" example "$kit" > "$record"
  check 0 Recorded
done
grep -qx sensitive .sbx/kits/example/file
commit
check 3 Outdated
check 0 Recorded --cached
git update-ref refs/remotes/origin/main HEAD
check 1 Recorded
# The SDK runner lacks jq. Simulate no missing plugins and echo the hook's message.
mkdir "$tmp/bin"
printf '%s\n' '#!/bin/sh' 'if [ "$1" = -cn ]; then echo "$4"; fi' > "$tmp/bin/jq"
chmod +x "$tmp/bin/jq"
hook() {
  SANDBOX_NAME=test CLAUDE_PROJECT_DIR="$PWD" PATH="$tmp/bin:$PATH" bash "$tmp/hook"
}
[[ $(hook) == *"kits have changed"* ]]
[[ $(WORKSPACE_DIR="/a path" hook) == *'--name test --workspace /a\ path'* ]]
rm "$record"
[[ -z $(hook) ]]
echo sensitive > "$record"
check 2 Unknown
printf '%s\n' codex example "$kit" > "$record"
git remote set-url origin "$tmp/sensitive"
check 1 Recorded --cached
check 2 Unknown
status=0
PATH=/missing /bin/bash .sbx/check-kits.sh || status=$?
[[ $status == 2 ]]
