#!/usr/bin/env bash
# Disposable Git layout, with a recording stub for every Docker operation.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git init -q "$tmp"
git -C "$tmp" -c user.name=test -c user.email=test@example.org commit -qm base --allow-empty
tree="$tmp/.claude/worktrees/Fix/api"
git -C "$tmp" worktree add -q --detach "$tree"
mkdir -p "$tree/.claude/hooks" "$tree/scripts"
cp .claude/hooks/worktree-project.sh "$tree/.claude/hooks/"
cp scripts/e2e.sh "$tree/scripts/"
cd "$tree"
export PATH="$tmp:$PATH" SANDBOX_NAME=test LOG="$tmp/log"
cat >"$tmp/docker" <<'STUB'
#!/usr/bin/env bash
echo "$*" >>"$LOG"
if [[ $* == 'compose --profile e2e config' ]]; then
  echo "name: $SELECTED"
  exit "${CONFIG_EXIT:-0}"
fi
STUB
chmod +x "$tmp/docker"
expected="social-tennis-wt-fix-api-$(printf %s Fix/api | cksum | cut -d' ' -f1)"
export SELECTED="$expected"
reject() {
  >"$LOG"
  if bash scripts/e2e.sh >"$tmp/out" 2>&1; then exit 1; fi
  grep -Fq "Expected project '${2:-$expected}', selected '$1'" "$tmp/out"
  [[ $(cat "$LOG") == 'compose --profile e2e config' ]]
}
run() {
  >"$LOG"
  bash scripts/e2e.sh "$@"
  grep -Fq "playwright test" "$LOG"
}
reject "$expected"
echo "COMPOSE_PROJECT_NAME=shared" >.env
reject "$expected"
echo "COMPOSE_PROJECT_NAME=$expected" >.env
mv .env assignment
ln -s assignment .env
reject "$expected"
mv -f assignment .env
# The main checkout has no linked worktree assignment even with a matching environment.
cp -r scripts "$tmp/"
(cd "$tmp" && reject "$expected" unknown)
SELECTED=shared reject shared
SELECTED=social-tennis-wt-other-123 reject social-tennis-wt-other-123
CONFIG_EXIT=1 reject unknown
run
grep -Fq -- "-p $expected -f docker-compose.yml stop api" "$LOG"
grep -q 'DROP DATABASE' "$LOG"
for arg in --project=mock --project=logic --keep-db; do
  SELECTED=shared run "$arg"
  if grep -Eq 'stop api|DROP DATABASE|config' "$LOG"; then exit 1; fi
done
unset SANDBOX_NAME
SANDBOX_VM_ID=old SELECTED=shared reject shared
unset SANDBOX_VM_ID
SELECTED=shared run --project=mock --project real -g ladder
grep -q 'DROP DATABASE' "$LOG"
grep -Fq 'playwright test --project=mock --project real -g ladder' "$LOG"
echo 'E2E reset checks passed'
