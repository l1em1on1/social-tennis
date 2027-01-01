# Docker Sandboxes setup

Runs Claude Code or Codex CLI inside a [Docker Sandbox](https://docs.docker.com/ai/sandboxes/) (`sbx`), so an agent gets the project's toolchain without anything landing on the host (ADR-0005). It's for agents: people edit on the host and run the stack with `docker compose` (the main README).

**Setting up a host for the first time?** Start with [SETUP.md](SETUP.md): the network policy, the secrets and the clones, in order.

How each step works, and why, is in the file that does it: `../sandbox.sh` (`--help` lists its options) and each kit's `kits/<kit>/<kit>.yaml`. This page is what you run, and what to watch for.

## Running

```bash
cd <your clone> && git switch main && git pull
./sandbox.sh --workspace <the agent's checkout>                  # Claude Code
./sandbox.sh --agent codex --workspace <the agent's checkout>    # Codex
```

The script creates the sandbox if there is none, starts it detached, so it runs on after you log out, and attaches. `--no-attach` leaves out the last step. If creating fails, `--debug` prints each kit's install output; in a sandbox that was created, the logs are at `/var/log/sbx-kits/<kit>/install-<n>.log`.

**Two clones.** The sandbox mounts the agent's checkout and can write all of it, `.git/` included. So keep a second clone for yourself, which no sandbox mounts, do your own git work there, and run `sandbox.sh` from it. Look at the agent's work on GitHub, or fetch its branches into your clone. Run nothing from the agent's checkout.

**Replacing a sandbox.** Kits attach at creation only, so a changed kit needs a new sandbox: `sbx rm <name>`, then the script again. The repo is a bind mount and stays; what's only in the sandbox goes. That's the owner's decision. Before removing one:

- Save the agent's memory notes, in `~/.claude`.
- Look through `git worktree list` for work that isn't committed and pushed.
- The sign-in and pairing go too (`~/.codex` for Codex). If you use it from your phone, keep the old sandbox until a new one, with its own `--name` and checkout, is paired and answers.

The script creates from `origin/main`'s kits only, unless given `--any-kits`.

**Updating.** Each part updates on its own:

- **sbx:** on the host, the way it was installed.
- **Claude Code:** the script updates it on every start. Sessions already open keep the old version.
- **Codex:** by hand, the CLI and then its Remote Control daemon. The second command restarts a running daemon, so let its tasks finish first:

  ```bash
  sbx exec -it social-tennis-codex project-codex update
  sbx exec -it social-tennis-codex project-codex app-server daemon update
  ```

## Kits

| Kit | For | Adds |
|---|---|---|
| `toolchain` | any agent | .NET SDK, Node, the C# and TypeScript language servers, Chromium |
| `context7` | any agent | the Context7 key, through the proxy |
| `github` | any agent | `gh` and `git push` as `l1em1on1-claude`, the token held by the proxy |
| `nuget` | any agent | nuget.org, for `dotnet restore` |
| `rtk` | any agent | the RTK binary |
| `claude-setup` | Claude Code | the plugins in `.claude/settings.json`, and RTK's hook |
| `codex-setup` | Codex | its MCP servers and permission settings (`config.toml`), RTK's hook, and ChatGPT's hosts |
| `codex-standalone` | Codex | the CLI, as `project-codex` |

A new Claude Code plugin also needs a line in `claude-setup`'s hook: its list is kept by hand.

The `security-guidance` plugin reviews each turn's diff, and each commit and push, on the subscription's usage. `ENABLE_STOP_REVIEW=0` or `ENABLE_COMMIT_REVIEW=0` in the environment turns either off.

Two rules for a kit:

- **A setup kit requires its agent** (`claude` or `codex`) and `rtk`, since it changes that agent's configuration and install hooks run in dependency order. Kits for any agent require none.
- **Nothing relies on a kit's `ENV`.** Tools are linked into `/usr/local/bin`, which is on every agent kit's `PATH`.

**Checking a kit after editing it.** Building it reads the descriptor strictly, so an unknown field is an error:

```bash
docker buildx build -f .sbx/kits/<kit>/<kit>.yaml -t sbx-kit-<kit>:dev .sbx/kits/<kit>
BUILDX_BUILDER=sbx-kit-builder sbx kit inspect ./.sbx/kits/<kit>    # on the host: also what this sbx supports
```

`sandbox.sh` makes that builder when it first creates a sandbox. Before then: `docker buildx create --name sbx-kit-builder --driver docker-container`. Docker's default one fails with "OCI exporter is not supported for the docker driver".

## Codex

Codex runs on sbx's shell agent, since the built-in Codex kit couldn't pair with Android. An existing plain shell sandbox can't be turned into one: create a new one, with `--name` if the default name is taken, and use that name for the boot service too.

**It runs with no approval prompts** (`--yolo`) and without its own sandbox, so the Docker sandbox is the only limit. Anyone who controls Codex through a paired device can run anything that sandbox permits, its GitHub access included. Protect paired devices and your ChatGPT account, and use only a workspace you trust.

### Sign in and pair Android

1. Run the script with `--no-attach` from a terminal, and complete the device login in your browser.
2. Run the pairing command it prints, and enter the code in the Android app, signed in to the same account. Keep both codes private.
3. Check that a new task runs in the mounted checkout before turning on [start at boot](#at-boot).

If the login expires, run the script interactively again.

**Credentials.** The ChatGPT login is stored under `~/.codex` in the sandbox, where anything the agent runs can read it. GitHub's and Context7's stay on the host. To stop remote access and sign out, turn off any [boot service](#at-boot) first, then:

```bash
sbx exec social-tennis-codex project-codex remote-control stop
sbx exec social-tennis-codex project-codex logout
```

**On the first session,** trust RTK's hook with `/hooks`: Codex runs it only then.

**What Codex goes without:**

- **LSP.** It finds symbols with `git grep`.
- **`security-guidance`.** It reads its own diff before committing, and the PR's review still runs.
- **`.claude/settings.json`'s hooks.** It runs the worktree hooks and the [kit check](#checking-installed-kits) itself.

If Context7's tools are missing or fail, follow [Check the session](../AGENTS.md#check-the-session).

## Remote Control

For Claude Code. For Android with Codex, see [Codex](#codex).

[Remote Control](https://code.claude.com/docs/en/remote-control) drives the sandbox's Claude Code from claude.ai/code or the Claude app, also after you log out of the host. `sandbox.sh` sets it up on every run: it turns on sbx's `claude.remoteControl` setting, which covers every sandbox on the machine, and starts a server in the sandbox that opens sessions on demand.

- **Sign in once:** run `/login` in an attached session, with the subscription account. An API key or a `claude setup-token` token can't use Remote Control. Until then the server retries every 30 seconds.
- **Watch it:** `sbx exec -it social-tennis tmux attach -t remote-control` (detach with Ctrl-b d). If it isn't on your phone's list, look here: it may be waiting for an answer.
- **After `sbx stop` or a daemon restart,** run the script again.
- **Turn it off:** `sbx settings set claude.remoteControl false`, for every running sandbox. The next run turns it on again unless you pass `--no-remote-control`, and so does the boot service unless it was installed with that flag. The flag alone doesn't stop a server that's already running: that takes `sbx stop`.

**Whoever is signed in to that claude.ai account can run anything the sandbox can:** Claude Code runs with `--dangerously-skip-permissions`, so the limits are the sandbox's own, the allowed hosts and the `l1em1on1-claude` token.

### At boot

On Linux with systemd, once the sandbox exists. For Codex, add `--agent codex` to the first command and use `sbx-social-tennis-codex` in the others:

```bash
./sandbox.sh --workspace <the agent's checkout> --install-service   # from your clone, on an up-to-date main
journalctl --user -u sbx-social-tennis           # what it did at boot
systemctl --user disable --now sbx-social-tennis # undo (stops this sandbox only),
rm -r ~/.local/share/sbx-social-tennis           # then remove the copy
```

The service runs a copy of the script kept outside the agent's checkout, which the sandbox can write, and only ever starts an existing sandbox. After a pull that changes `sandbox.sh`, run `--install-service` again. A run by hand warns when the copy is out of date.

"Remains running after unit stopped" and "Found left-over process" in the journal are expected: sbx's daemon stays up for the other sandboxes.

## Context7 API key

The script asks for the key (from the [Context7 dashboard](https://context7.com/dashboard)) the first time. Give it the raw `ctx7sk-...` key. To replace it: `./sandbox.sh --set-secret context7`. An exported `CONTEXT7_API_KEY` on the host does nothing, and the Docker MCP Toolkit's copy can't be reused.

The key stays on the host: in the sandbox `CONTEXT7_API_KEY` holds a stand-in, and the proxy puts the real one on requests to Context7.

## GitHub access

The agent works as its own account, **`l1em1on1-claude`**, a collaborator with write access to this repo and nothing else. As with Context7, the script asks for its token once, and the token never enters the sandbox. To replace it: `./sandbox.sh --set-secret github`.

Create the token signed in as `l1em1on1-claude`, at [github.com/settings/tokens](https://github.com/settings/tokens):

- **Classic,** with the scopes `repo`, `workflow` (to push changes under `.github/workflows/`) and `read:org` (`gh pr edit` fails without it). A fine-grained token can't reach a repo the account only collaborates on.
- **With an expiry.** When it lapses, `gh` and `git push` fail with 401.

**Never store your own token,** for example `sbx secret set github -t "$(gh auth token)"`, which a generic sandbox hint suggests for a failed push. Every PR the agent opens would be yours, and GitHub won't let you approve your own.

To check, inside the sandbox (`gh auth status` can mislead, as the proxy supplies the credentials):

```bash
gh api user --jq .login                                          # must print l1em1on1-claude
gh api repos/l1em1on1/social-tennis --jq .permissions.push       # true: can push, though not to a protected branch
```

Pair the account with a ruleset on `main` that requires a PR with a code owner's approval, with Repository admin in the bypass list, so the agent can open PRs but only you merge them.

SSH to GitHub is blocked, so the kit has git use HTTPS for `git@github.com:` addresses, in the agent's global config. The repo's own config stays on SSH.

## NuGet restore

The C# language server reads each project's restored packages, so without a restore it reports every package type (`Fact`, `Assert`, `WebApplicationFactory`) as missing. `.claude/hooks/lsp-restore.sh` restores what's out of date, .NET and npm, as a Claude Code session starts, and the worktree hook does the same in a new worktree. Its log is `/tmp/social-tennis-lsp-restore.log`. When a project's packages change it updates `packages.lock.json` too: commit that with them.

If types are still missing, the server loaded before the first restore finished: run `/reload-plugins`, or start a new session.

Builds in compose don't touch it: they write to `obj/container/` and `bin/container/` (`api/Directory.Build.props`).

## Checking installed kits

Inside either sandbox, from the repo root:

```bash
bash .sbx/check-kits.sh
```

It compares the kits the sandbox was created with to `main`'s, and changes nothing. Exit 0 means they match, 1 that they differ, 2 that it can't tell (an older Codex sandbox, `--any-kits`, a missing tool), and 3 to run `git fetch origin main` and try again. `--cached` skips the remote check.

Before replacing a sandbox that differs, do what "Replacing a sandbox" says under [Running](#running).

## Launcher checks

After changing `sandbox.sh` or `check-kits.sh`, from the repo root. They use pretend host commands, so they create no sandbox and need no sign-in:

```bash
docker compose run --rm -T --no-deps -v "$PWD:/project:ro" -w /project api-tests bash -c 'bash .sbx/test-codex.sh && bash .sbx/test-kits.sh'
```
