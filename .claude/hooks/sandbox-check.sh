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

# sandbox.sh writes a record here when it creates the sandbox: its agent, the
# names of its kits, and their git trees (sandbox.sh's kit_trees), a line each.
# Only those kits are compared, so a change to another agent's setup kit says
# nothing here. A record from before #558 is one line, the tree of all of
# .sbx/kits, and is compared with that. One created before any record, or
# with --any-kits, has no file, and isn't judged.
agent="" kits="" created_from=""
{ read -r agent; read -r kits; read -r created_from; } 2>/dev/null < "$config/sandbox-kits"
on_main=""
if git -C "$repo" rev-parse -q --verify origin/main:.sbx/kits >/dev/null 2>&1; then
  if [ -z "$kits" ]; then
    created_from=$agent agent=""
    on_main=$(git -C "$repo" rev-parse origin/main:.sbx/kits)
  else
    for k in $kits; do
      t=$(git -C "$repo" rev-parse -q --verify "origin/main:.sbx/kits/$k") || t=none
      on_main+="${on_main:+ }$t"
    done
  fi
fi

problems=()
[ -z "$missing" ] || problems+=("these plugins aren't installed: $missing")
if [ -n "$created_from" ] && [ -n "$on_main" ] && [ "$created_from" != "$on_main" ]; then
  problems+=("main's kits have changed since it was created")
fi
((${#problems[@]})) || exit 0

said="This sandbox is out of date: ${problems[0]}"
[ ${#problems[@]} -eq 1 ] || said+="; and ${problems[1]}"
# Quoted, so the command can be pasted as it is; sbx sets WORKSPACE_DIR.
workspace="<this checkout>"
[ -z "${WORKSPACE_DIR:-}" ] || workspace=$(printf '%q' "$WORKSPACE_DIR")
# Recreating needs the agent named: once removed, the sandbox can't say it.
agent_flag=""
[ -z "$agent" ] || [ "$agent" = claude ] || agent_flag=" --agent $agent"
said+=". To recreate it, on the host, in your own clone on an up-to-date main (.sbx/README.md, \"Two clones\"): sbx rm $SANDBOX_NAME, then ./sandbox.sh$agent_flag --name $SANDBOX_NAME --workspace $workspace. That deletes the agent's memory notes."
jq -cn --arg said "$said" '{systemMessage: $said, hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: $said}}'
