#!/usr/bin/env bash
# SessionStart hook (.claude/settings.json): say when this sandbox is behind
# the repo. sbx adds kits and their plugins only when it creates a sandbox, and
# a plugin the settings enable but nothing installed is silently absent. Both
# the owner (systemMessage) and Claude (additionalContext) are told.
set -u
# Only in the sandbox: on the host, plugins are the user's own business.
[ -n "${SANDBOX_NAME:-}" ] && command -v jq >/dev/null 2>&1 || exit 0

repo="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
settings="$repo/.claude/settings.json"
config="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
installed="$config/plugins/installed_plugins.json"
[ -f "$installed" ] || installed=/dev/null

missing=$(jq -rn --slurpfile settings "$settings" --slurpfile installed "$installed" '
  [$settings[0].enabledPlugins // {} | to_entries[] | select(.value) | .key]
  - [$installed[0].plugins // {} | keys[]]
  | map(sub("@.*"; "")) | join(", ")' 2>/dev/null)

problems=()
[ -z "$missing" ] || problems+=("these plugins aren't installed: $missing")
bash "$repo/.sbx/check-kits.sh" --cached >/dev/null
if [[ $? == 1 ]]; then
  problems+=("main's kits have changed since it was created")
fi
((${#problems[@]})) || exit 0

said="This sandbox is out of date: ${problems[0]}"
[ ${#problems[@]} -eq 1 ] || said+="; and ${problems[1]}"
said+=". Removal deletes sandbox memory notes. Save them and check worktrees first (.sbx/README.md, Checking installed kits)."
if [[ -n ${WORKSPACE_DIR:-} ]]; then
  printf -v launch './sandbox.sh --agent claude --name %q --workspace %q' "$SANDBOX_NAME" "$WORKSPACE_DIR"
  said+=" Only for unpaired Claude after owner-approved removal, relaunch from the host clone with $launch."
fi
jq -cn --arg said "$said" '{systemMessage: $said, hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: $said}}'
