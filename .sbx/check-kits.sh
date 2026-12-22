#!/usr/bin/env bash
# Run inside the sandbox. The Claude hook uses --cached to stay offline.
set -u
unknown() { echo "Unknown: $1"; exit 2; }
command -v git >/dev/null || unknown "Git unavailable"
repo=$(cd "$(dirname "$0")/.." && pwd) || unknown "checkout unavailable"
record=${CLAUDE_CONFIG_DIR:-$HOME/.claude}/sandbox-kits
[[ -r "$record" ]] || unknown "no creation record"
mapfile -t lines < "$record" || unknown "cannot read creation record"
case ${#lines[@]} in
  1) # Before #558 the record covered the entire kits directory.
    kits=("")
    recorded=${lines[0]} ;;
  3)
    [[ ${lines[0]} == claude || ${lines[0]} == codex ]] || unknown "invalid agent"
    read -ra kits <<< "${lines[1]}"
    recorded=${lines[2]} ;;
  *) unknown "invalid creation record" ;;
esac
read -ra trees <<< "$recorded"
(( ${#trees[@]} && ${#trees[@]} == ${#kits[@]} )) || unknown "incomplete creation record"
main=$(git -C "$repo" rev-parse --verify 'origin/main^{commit}' 2>/dev/null) || unknown "origin/main unavailable"
if [[ ${1:-} != --cached ]]; then
  remote=$(GIT_TERMINAL_PROMPT=0 git -C "$repo" ls-remote --exit-code origin refs/heads/main 2>/dev/null) ||
    unknown "cannot verify current main"
  if [[ ${remote%%[[:space:]]*} != "$main" ]]; then
    echo "Outdated comparison: fetch origin main and retry"
    exit 3
  fi
fi
git -C "$repo" rev-parse --verify "$main:.sbx/kits" >/dev/null 2>&1 || unknown "kits unavailable"
changed=false
for i in "${!kits[@]}"; do
  kit=${kits[i]}
  [[ $kit =~ ^[a-z0-9-]+$ || ( -z $kit && ${#lines[@]} == 1 ) ]] || unknown "invalid kit name"
  [[ ${trees[i]} =~ ^[0-9a-f]{40}$ ]] || unknown "invalid fingerprint"
  current=$(git -C "$repo" rev-parse --verify "$main:.sbx/kits${kit:+/$kit}" 2>/dev/null) || current=none
  [[ $current == "${trees[i]}" ]] || changed=true
done
if "$changed"; then
  echo "Recorded kits differ from origin/main"
  exit 1
fi
echo "Recorded kits match origin/main"
