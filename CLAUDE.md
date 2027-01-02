@AGENTS.md

## Claude Code

What follows only Claude Code has. The rules above apply to it as to every agent.

### Deferred tools

Use `ToolSearch` with `select:LSP` for the language server. Search for `Context7` to load its library lookup and docs query tools.

### Symbols through LSP

Use the `LSP` tool for questions about a symbol:

- `findReferences` before renaming anything or changing a signature.
- `goToDefinition` and `hover` to see what a type is; on `.cs`, instead of compiling.

If C# lookups report every package type missing, run `/reload-plugins`. If LSP reports "command not found" on the host, use the shared symbol lookup fallback immediately. The project provides language servers only in the Docker Sandbox.

### Worktrees

Make worktrees through Claude Code (`claude --worktree <name>`, or `"#<PR>"` for a pull request's head) or the hooks above. Claude Code keeps a subagent's or workflow agent's worktree (`isolation: "worktree"`) when the agent finishes: remove it with the remove hook, as above.

**Enter the worktree you work in.** The language servers answer for the folder the session is in. From the main checkout they read its code, so a lookup on a worktree's file finds nothing, or old code. Switch the session with the `EnterWorktree` tool and the worktree's `path` (make a new one with the create hook first). That starts both servers in the worktree. A C# server takes about 20 seconds to load, so retry an empty lookup once before falling back to grep.

### Cost

Most of a session's cost is its own conversation: what goes in, then reading it again on every call. So keep it small:

- **Use these two agents without asking** (`.claude/agents/`, on Haiku, read-only). `Explore` is for a search over many files when only the answer matters. `log-reader` is for a long log: save it to a file, then hand over the path. Read a file yourself when you're about to change it, and check a finding before acting on it. Any other agent, or a workflow (`.claude/workflows/`, with its `auditor`), needs the owner's request. Asking for a skill that starts agents counts as one.
- **Conversations are summarised early** (`autoCompactWindow` in `.claude/settings.json`). Going lower costs more in summaries than it saves. What must outlive a summary goes on the ticket.

### RTK and commits

RTK's hook leaves `git commit` and `git push` as they are, because `security-guidance` reviews them: run them as plain `git commit` and `git push` in the worktree.
