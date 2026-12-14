# Hits & Giggles: tennis leagues and socials

A mobile-first web app where club members join leagues, arrange games and record scores. A Next.js BFF (`web/`) proxies to an ASP.NET Core API (`api/`) over Postgres (ADR-0001). GPLv3.

## Docker for every build

Run every build, test, migration, package install and codegen as a compose service: `docker compose run --rm <service> <command>` (ADR-0005). The host has Docker and an editor, no toolchain. Write every new workflow, script, README command and CI step the same way.

## Format before committing

Web code is formatted by Prettier. Before committing a change under `web/`, run `docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --no-deps web sh -c "npm ci --no-audit --no-fund --loglevel=error && npm run format"` (installing first: the service's `node_modules` volume may be empty, or from before Prettier); CI's lint job fails on unformatted code.

## Library docs first

Before writing, changing or reviewing code that uses a library or framework (Next.js, React, EF Core, ASP.NET Core, Npgsql, openapi-fetch, openapi-typescript, Tailwind, xUnit, …), query Context7: `resolve-library-id`, then `query-docs`, one question per concept. The docs outrank memory; when they change a decision, cite them in the code comment or PR. For Next.js, also read the guide in `web/node_modules/next/dist/docs/`.

## Symbols through LSP

Use the `LSP` tool for questions about a symbol:

- `findReferences` before renaming anything or changing a signature.
- `goToDefinition` and `hover` to see what a type is; on `.cs`, instead of compiling.

The language servers run in the Docker Sandbox (`./sandbox.sh`, `.sbx/README.md`); builds still run in compose. If C# lookups report every package type missing, run `/reload-plugins`. An LSP "command not found" means the session is on the host: say so, and use grep.

Make and remove worktrees through Claude Code (`claude --worktree <name>`, or `"#<PR>"` for a pull request's head) or its hooks, so each gets its packages restored for LSP and its own compose project (`COMPOSE_PROJECT_NAME` in its `.env`): `echo '{"name":"<name>"}' | bash .claude/hooks/worktree-create.sh`, and `echo '{"worktree_path":"<path>"}' | bash .claude/hooks/worktree-remove.sh`. They live in `.claude/worktrees/` (gitignored). Claude Code keeps a subagent's or workflow agent's worktree (`isolation: "worktree"`) when the agent finishes: remove it with the remove hook once `git -C <path> status --porcelain` prints nothing and its branch is merged or dropped, since the hook deletes uncommitted changes (`git worktree list` lists them).

**Enter the worktree you work in.** The language servers answer for the folder the session is in. From the main checkout they read its code, so a lookup on a worktree's file finds nothing, or old code. Switch the session with the `EnterWorktree` tool and the worktree's `path` (make a new one with the create hook first). That starts both servers in the worktree. A C# server takes about 20 seconds to load, so retry an empty lookup once before falling back to grep.

## Docs point to the source

A fact a file holds lives in that file: a version or pin, an endpoint and its refusals, a setting, a command, a feature's rule. A doc names the file, since a copy is a cache that goes stale. What a doc holds is what no single file shows: how the parts fit, a convention that spans files, the reason behind a choice. A pin's reason is a comment beside it; `web/package.json` takes no comments, so its pins' reasons are in `docs/architecture.md`, "Pins".

`docs/architecture.md` maps the system as built: the services and how a request crosses them, the seams (the contract pipeline, the web's writes, notifications, the testing seam), where each part lives, and its mermaid diagrams. A change to that shape (a service, a seam, a folder, how builds, tests or deploys run) updates it in the same commit.

## Own the code you touch

- **Ownership:** the quality of every file your change touches is yours. Fix there what you'd flag in a review, as far as Boy Scout goes (`docs/agents/clean-code.md`).
- **Initiative:** a problem outside your change becomes an issue or a line in your report.
- **Collaboration:** when a rule and the task disagree, say so and ask.
- **Correct a design that's grown:** go back to what the issue asks for, simplify, separate the concerns, and build only what's needed now.

## Reports

Report in a few lines: what changed, what was checked (the command and its result), and what the owner needs to do. Leave out routine steps, but always say when a check was skipped or done differently from these rules (grep instead of LSP, say). Reasons belong beside the code, or in the doc that holds the rule: name it.

## Agent skills

- **Taking a ticket to a merged PR,** before planning, pushing or opening one: `docs/agents/workflow.md`.
- Issues, PRs and their bodies: GitHub through `gh`, in `docs/agents/issue-tracker.md`.
- Building images or running tests in the sandbox, and when either fails: `docs/agents/local-stack.md`.
- Triage labels: `docs/agents/triage-labels.md`.
- API endpoints, one static class each (ADR-0010): `docs/agents/api-endpoints.md`.
- Clean code, before writing or reviewing code in `api/` or `web/`: `docs/agents/clean-code.md`.
- Domain language, `CONTEXT.md`, and when a decision earns an ADR (rarely): `docs/agents/domain.md`.
- Words members read (screens, messages, emails, guides): the club-mate voice, `docs/tone-of-voice.md`.

## RTK

RTK compacts command output; its hook rewrites Bash commands (`git status` becomes `rtk git status`), except `git commit` and `git push`, which `security-guidance` reviews: run them as plain `git commit` and `git push` in the worktree. Wrap a compose run to see only failures, and use `rtk proxy <cmd>` for the raw output:

```bash
rtk test scripts/e2e.sh                                  # Playwright
rtk test docker compose run --rm api-tests                # xUnit
rtk err docker compose build web                          # build errors
```
