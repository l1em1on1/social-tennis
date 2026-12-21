# Docker Sandboxes setup

Runs Claude Code or Codex CLI inside a [Docker Sandbox](https://docs.docker.com/ai/sandboxes/)
(`sbx`), so an agent gets the project toolchain without anything landing on the
host (ADR-0005). It is for agents: people edit on the host and run the stack
with `docker compose` (see the main README).

The launcher runs Claude Code with sbx's Claude agent or [Codex](#codex)
with the shell agent and the standalone installer. Both get the same
development tools through v3 mixin kits.

**Setting up a host for the first time?** Start with [SETUP.md](SETUP.md): the
network policy, the secrets and the clones, in order.

For any agent:

- `kits/toolchain/`: the .NET 10 SDK (with ICU), Node 24, `csharp-ls` and
  `typescript-language-server`, linked into `/usr/local/bin`, for an agent's
  LSP plugins, plus an install hook that adds Debian's Chromium and
  `python3-venv`. Chromium is the browser the Playwright MCP server drives
  (headless, set by the kit's `PLAYWRIGHT_MCP_*` args, which both agents' setups
  use). `python3-venv` lets Claude Code's `security-guidance` build the venv
  for its Agent SDK. It allows egress to npm and PyPI, which that server and
  `security-guidance` fetch from.
- `kits/context7/`: the Context7 MCP server's API key, through the sandbox
  proxy, and egress to it.
- `kits/github/`: `gh` (issues, PRs) and `git push` to github.com over HTTPS as
  `l1em1on1-claude`, with the token held by the sandbox proxy.
- `kits/nuget/`: egress to `api.nuget.org`, so `dotnet restore` works and
  `csharp-ls` can resolve packages. See [NuGet restore](#nuget-restore).
- `kits/rtk/`: the RTK binary.

Each agent's own, which `sandbox.sh` adds for that agent only:

- `kits/claude-setup/`: the Claude Code plugins in `.claude/settings.json`,
  Context7's included, from a list kept by hand in the hook (add a line there
  with each new plugin), and RTK's Claude Code hook, registered at creation. RTK
  leaves `git commit` and `git push` as typed, so `security-guidance` reviews
  them. `security-guidance` reviews each turn's diff, and each commit or push,
  on the subscription's usage; `ENABLE_STOP_REVIEW=0` or
  `ENABLE_COMMIT_REVIEW=0` in the environment turns either off.
- `kits/codex-setup/`: Codex's Context7 and Playwright MCP servers
  (`config.toml`, installed as `/etc/codex/config.toml`), RTK's Codex hook, and
  egress to chatgpt.com and auth.openai.com for a ChatGPT-plan sign-in.
- `kits/codex-standalone/`: supplies Codex to `codex-setup` on the shell
  agent. Its `project-codex` command uses the installed package in the
  mounted workspace and leaves the host API key out of the process.

Each kit is a directory with a descriptor, `<kit>.yaml`. The toolchain and rtk
kits also have `<kit>.dockerfile` for their image content. The Codex kits
copy `config.toml` (codex-setup) and `project-codex` (codex-standalone) into
the image. The format is Docker's
[sandbox kit spec](https://github.com/docker/sandbox-kit-spec), v3. Its
capabilities include `network-policy@1` (egress), `credential@1` (a
proxy-held secret), `lifecycle@1` (install hooks) and `agent-context@1`/`@2`
(instructions for the agent).

**Checking a kit after editing it.** Build it with the kit frontend. It decodes
the descriptor strictly, so an unknown field is an error, and it needs only
Docker:

```bash
docker buildx build -f .sbx/kits/<kit>/<kit>.yaml -t sbx-kit-<kit>:dev .sbx/kits/<kit>
```

On the host, `sbx kit inspect ./.sbx/kits/<kit>` also checks the kit against
what that sbx supports. A kit with a build (toolchain, rtk, codex-setup, codex-standalone) needs
the Buildx builder `../sandbox.sh` creates, since Docker's default one can't
export what sbx builds ("OCI exporter is not supported for the docker driver"):

```bash
BUILDX_BUILDER=sbx-kit-builder sbx kit inspect ./.sbx/kits/codex-setup
```

It exists once `../sandbox.sh` has created a sandbox; before that, make it
with `docker buildx create --name sbx-kit-builder --driver docker-container`.

**Hooks run after the agent kit's.** Install hooks run in dependency order,
a provider's before its requirers'. So each setup kit, which changes its
agent's configuration, requires that agent (`claude` or `codex`), and `rtk`
for the binary its `rtk init` runs. The kits for any agent require none.

**Nothing relies on a kit's `ENV`**. The tools are linked into `/usr/local/bin`, which is
already on the agent kits' `PATH`. .NET finds its runtime through
`/etc/dotnet/install_location`. The github kit's commit identity uses args
with `env:`, the spec's way to set the container's environment.

## Running

**Two clones.** The sandbox mounts one checkout, the agent's, and can write
all of it, `.git/` included. Keep a second clone for yourself, which the
sandbox never mounts. Do your own git work there (pull, review, try a branch),
and run `sandbox.sh` from it, naming the agent's checkout with `--workspace`:

```bash
git clone https://github.com/l1em1on1/social-tennis.git <your clone>   # once
cd <your clone> && git switch main && git pull
./sandbox.sh --workspace <the agent's checkout>
```

The script then reads the kits and runs git in your clone, and the sandbox
mounts the agent's checkout. Run without `--workspace`, it uses the checkout
it's in, as before, and warns. Look at the agent's work on GitHub, or fetch its
branches into your clone; run nothing from its checkout. A sandbox keeps the
workspace it was created with, so an existing one needs no change: run it from
your clone with `--workspace` from now on, and install the boot service from
there. The examples below say `../sandbox.sh`, from `.sbx/`; add
`--workspace` when you run them from your clone. Install the boot service
after the sandbox exists: it only starts one.

`../sandbox.sh` does all of this. It needs sbx 0.51 or later, and checks the
version. If creating fails, `../sandbox.sh --debug` passes sbx's `-D`, which
prints each kit install hook's output and the startup log. In a sandbox that
was created, the install logs are at `/var/log/sbx-kits/<kit>/install-<n>.log`
(`sbx exec <name> cat ...`). By hand:

Store the secrets: the commands are in [SETUP.md](SETUP.md), "Secrets", and
what each holds is in [GitHub access](#github-access) and
[Context7 API key](#context7-api-key). They are global,
for every sandbox: that is sbx's default since v0.38.0, and the old `-g` flag
now only prints a deprecation warning (#173).

Then create the sandbox with the kits. The first time, sbx builds the
toolchain and rtk kits' images, which takes a few minutes. It builds a kit
directory on demand, cached by its source, with the host's Docker Buildx
([kit spec README](https://github.com/docker/sandbox-kit-spec#readme),
"The local loop"). That needs a builder that exports OCI images, which
Buildx's default `docker` driver can't do with Docker's classic image store:
`OCI exporter is not supported for the docker driver`. So `../sandbox.sh`
creates a `docker-container` builder, `sbx-kit-builder`, once, and selects it
with `BUILDX_BUILDER` for `sbx create`. By hand:

```bash
docker buildx create --name sbx-kit-builder --driver docker-container --bootstrap
BUILDX_BUILDER=sbx-kit-builder sbx create ...     # as below
```

The builder is a BuildKit container on the host's Docker, and it keeps the
build cache. `docker buildx rm sbx-kit-builder` removes both. Setting
`SBX_KIT_BUILDER=sandbox` instead builds in a builder sandbox, with no host
Docker needed; the script leaves either variable alone when it is already
set.

```bash
sbx create --name social-tennis \
  --kit ./.sbx/kits/toolchain --kit ./.sbx/kits/context7 --kit ./.sbx/kits/github \
  --kit ./.sbx/kits/nuget --kit ./.sbx/kits/rtk --kit ./.sbx/kits/claude-setup \
  claude <the agent's checkout>
sbx settings set claude.remoteControl true       # see Remote Control below
sbx run --name social-tennis -- --remote-control
```

For Codex, follow [Codex](#codex) below.

Kits are attached at creation only. To try a changed kit safely, give the
launcher a new name and the same agent. To replace a sandbox, remove it
only after saving any sandbox-local work, then run the original launcher
command again. For example, after removing the standalone sandbox, repeat
`../sandbox.sh --agent codex` with the same workspace. You will need
to sign in and pair again.

**A Claude sandbox created before #558 needs that once.** Its kits moved: the
plugins and RTK's hook are now in `claude-setup`, which it lacks. It keeps
working as it is, but `sandbox-check.sh` reports main's kits as changed until
it is created again. The workspace is a bind
mount, so neither touches the repo. `sbx rm` does delete the sandbox's
`~/.claude`, and the agent's memory notes with it. For a replacement, follow [Checking installed kits](#checking-installed-kits).

`../sandbox.sh` creates a sandbox only from `origin/main`'s kits, unless given
`--any-kits`: one created from an old branch would lack what `main`'s settings
rely on. It compares the kits that sandbox's agent uses (the shared kits
and its agent-specific kits), so a change to the other agent's setup kit doesn't count.
Both agents record their kit fingerprints in `~/.claude/sandbox-kits` on creation.
The Claude session hook checks the cached `origin/main` and installed plugins.

For Claude Code, `../sandbox.sh` runs `claude update` inside the sandbox on
every start, before attaching. Codex stays at the version its standalone kit
carried at creation. A failed update (e.g.
offline) prints a warning and attaches anyway.

Each kit's `agent-context` text reaches the agent through its global
instructions file in the sandbox: `~/.claude/CLAUDE.md` for Claude Code,
`~/.codex/AGENTS.md` for Codex. sbx writes it into a section it manages there
and keeps the rest of the file. That file is outside the workspace, so the
repo's own tracked `CLAUDE.md` and `AGENTS.md` are never modified. The agent
reads both.

## Codex

The launcher installs standalone Codex on sbx's shell agent. The built-in
Codex kit could not complete Android pairing in [#588](https://github.com/l1em1on1/social-tennis/issues/588).
Kits are fixed at creation. If an older sandbox occupies the default name,
add `--name` with the name of an existing paired project shell or a fresh
sandbox. Use the same name when installing or updating the boot service.

Interactive launches with `./sandbox.sh --agent codex` use `--yolo` on both
first launch and reattach. Codex skips approval prompts and its own sandbox.
The Docker sandbox still applies. Only use a workspace you trust.

By default, anyone who can control Codex through a paired device, including
Android, can run commands without approval in every workspace in the sandbox.
Those commands have access to everything the Docker sandbox permits, including
its GitHub permissions and allowed network destinations. Protect paired devices
and your ChatGPT account. User settings, clients and managed policies can
override these defaults.

Existing sandboxes keep their installed kit. To adopt the defaults there,
copy the two top-level permission settings from `kits/codex-setup/config.toml`
to the top of `~/.codex/config.toml` inside the sandbox, replacing any existing
values for those keys. Start a new session.

### Sign in and pair Android

From your own clone on the Linux host, adjust the example path to the
agent's checkout. Keep your existing sandbox. Use a separate checkout
if you plan to work in both at once.

```bash
./sandbox.sh --agent codex --workspace "$HOME/AI/social-tennis-codex" --no-attach
```

The first run needs a terminal. Complete the device login in your browser.
The launcher verifies the saved login, starts the daemon and checks that
its local socket responds before printing the command for a short-lived
pairing code. The relay may still be connecting. Run the printed command on the host
and enter the code in the Android
app while signed in to the same account. Keep both codes private. Check that
a new task runs in the mounted checkout before enabling unattended startup.

Repeat the launcher command without `--no-attach` for the CLI, or replace it
with `--install-service` for startup at boot (Linux with systemd). The service reuses
the login. If it expires, run the launcher interactively again. The shell
sandbox needs the standalone kit at creation. An existing plain shell
sandbox cannot acquire it on restart.

**Credentials.** Native device sign-in stores ChatGPT credentials under
`~/.codex` inside the sandbox. Processes running as the agent can read them.
GitHub and Context7 still use the host proxy. To stop remote access and
sign out, disable any boot service first, then run these on the host
(substitute your name if you used `--name`).

```bash
sbx exec social-tennis-codex project-codex remote-control stop
sbx exec social-tennis-codex project-codex logout
```

**What the codex-setup kit adds.** Its `config.toml` becomes
`/etc/codex/config.toml`, Codex's system config layer, merged under
`~/.codex/config.toml`. It configures these servers.

- Context7, as a streamable HTTP server whose `bearer_token_env_var` is the
  context7 kit's `CONTEXT7_API_KEY` sentinel. Codex sends `Bearer <sentinel>`
  and the proxy sets `Bearer <real key>`, as for Claude Code's plugin.
- Playwright, as `npx @playwright/mcp@latest`, with the toolchain kit's
  `PLAYWRIGHT_MCP_*` settings and the proxy variables passed through by name
  (Codex gives a stdio server only a few variables of its own).

In Codex, look for the Context7 library lookup and docs query in the session’s MCP tools, including deferred tools. A successful query confirms the connection. For missing tools or failed calls, follow [Check the session](../AGENTS.md#check-the-session).

It also runs `rtk init -g --codex`, which registers RTK as a `PreToolUse` hook
in `~/.codex/hooks.json`. **Codex runs that hook only once it is trusted**: on
the first session it says hooks need review; trust RTK's with `/hooks`. Codex
keeps the answer in the sandbox.

**What Codex goes without**, and what it does instead (the kit's
`agent-context` tells it the same):

- **The LSP plugins.** Codex has no LSP tool, so it finds symbols with
  `git grep`, and says so in its report.
- **`security-guidance`'s review of commits and pushes**, a Claude Code
  plugin. Codex reads its own diff before committing; the PR's review still
  runs.
- **`.claude/settings.json`'s hooks.** No `SessionStart` restore (there are
  no language servers to feed). Run the [kit check](#checking-installed-kits)
  manually in Codex. No worktree hooks either, so Codex makes and removes its
  worktrees by running `.claude/hooks/worktree-create.sh` and
  `worktree-remove.sh` itself.

Each launch starts the app-server daemon unless you pass
`--no-remote-control`. That flag leaves an already running daemon alone.

## Remote Control

This section covers Claude Code. For Android with Codex, see [Codex](#codex).

[Remote Control](https://code.claude.com/docs/en/remote-control) drives the
sandbox's Claude Code from claude.ai/code or the Claude mobile app, **also
after you log out of the host** (#179). `../sandbox.sh` sets it up on every
run, in four parts:

- **`sbx settings set claude.remoteControl true`**, on the host. sbx keeps
  Remote Control's environment and session credentials on the host, and its
  proxy supplies them to a sandbox only while this setting is on
  ([sbx docs](https://docs.docker.com/ai/sandboxes/agents/claude-code/#remote-control)).
  With it off, `/remote-control` inside the sandbox registers a session that
  never connects. The setting is host-wide — it covers every sandbox on the
  machine — and takes effect on running sandboxes within seconds.
- **`sbx run -d --name social-tennis`**, which starts the sandbox detached. So closing the
  terminal, or logging out, doesn't stop it. `sbx run --name social-tennis`
  still attaches to it.
- **A Remote Control server**: `claude remote-control`, Claude Code's server
  mode, which has no local session. claude.ai/code and the app list it as
  `social-tennis` and start sessions in the repo on demand (`--spawn
  same-dir`, `--permission-mode bypassPermissions`). It runs in a tmux session
  in the sandbox, `remote-control`, started through `sbx exec`. The server's loop restarts it every
  30 seconds if it exits. To watch it:
  `sbx exec -it social-tennis tmux attach -t remote-control` (detach with
  Ctrl-b d).
- **`sbx run ... -- --remote-control`** (unless `--no-attach`), so the session
  you attach to starts already connected too. It appears in the session list
  under the sandbox's hostname.

The server lives as long as the sandbox runs. After `sbx stop` or a daemon
restart, run `../sandbox.sh` again, with `--no-attach` to start everything and
exit.

**At boot, with no login** (#180, Linux with systemd):
`../sandbox.sh --install-service` writes a systemd user unit,
`~/.config/systemd/user/sbx-social-tennis.service`, and enables it. The unit
is a oneshot that runs a copy of `sandbox.sh` with `--no-attach --no-create`
at boot, adding `--no-remote-control` and `--debug` when you pass them with
`--install-service`. sbx starts its daemon on demand, and
`RemainAfterExit=yes` leaves the daemon running in the unit's cgroup after the
script exits. The option also runs `loginctl enable-linger`, so your user's
systemd starts at boot without a login and keeps running after logout. The
secrets are asked for in your terminal first, because the service has no one
to ask. The unit retries every 30 seconds if the script fails.

**The unit runs a copy, installed outside the checkout.** The sandbox can
write the checkout, so `--install-service` copies `sandbox.sh` to
`~/.local/share/sbx-social-tennis/` and the unit runs that. With
`--no-create` it only starts the existing sandbox: if there is none, it fails
and says to create it by hand, since creating is the one step that reads a
checkout. The copy is the script as it was when you installed it, so install
from your clone ("Two clones"), on `main` after a pull. The unit keeps the
`--workspace` you install with. A run by hand warns while the copy differs,
and prints the command that updates it with the same workspace and options.

**Stopping the unit stops this sandbox only.** The unit sets
`KillMode=process`. Stopping it runs
`sbx stop <name>`, and the daemon and every other sandbox keep running. So
does a failed start before its retry. A start that times out kills only the
script, and an `sbx` command it was running finishes beside the retry. Because the daemon is left
in the unit's cgroup, the journal says "remains running after unit stopped" on
a stop and "Found left-over process" on the next start. Both are expected.

```bash
./sandbox.sh --workspace <the agent's checkout> --install-service   # from your clone
journalctl --user -u sbx-social-tennis           # what it did at boot
systemctl --user disable --now sbx-social-tennis # undo (stops this sandbox only),
rm -r ~/.local/share/sbx-social-tennis           # then remove the copy
```

After a pull that changes `sandbox.sh`, run `--install-service` again to
update the copy and rewrite the unit. That takes effect at once and doesn't
restart the sandbox. A unit written before this runs the checkout's script,
and one written before `KillMode=process` (#180) kills the daemon on a stop:
both are replaced the same way.

There is no kit for it and no extra egress.

**It needs a claude.ai sign-in inside the sandbox**: run `/login` once, in an
attached session, and choose the subscription account. Until then the server
prints "You must be logged in to use Remote Control" and retries. An API key
stored with `sbx secret set anthropic` runs Claude Code but cannot use Remote
Control, and neither can a `claude setup-token` token.

**The server's first start asks "Enable Remote Control? (y/n)", and the loop
answers `y` itself.** Until that question is answered, the server isn't on
your phone's list. Then the only entry is the session you attached to, which
goes away when you exit it. For the first 2 minutes of each start, the loop types `y` and then Enter, but
only when the pane's last line is exactly that question. Claude Code stores
the answer in the sandbox's `~/.claude.json`, so it is asked again only after
`sbx rm`. If a Claude Code update changes the wording, nothing is typed and
the server waits as before: answer it in the tmux session above.

`../sandbox.sh --no-remote-control` starts no server, attaches without
Remote Control and leaves the sbx setting as it is. A server already running
keeps running until the sandbox stops. To turn it off for running sandboxes too:

```bash
sbx settings set claude.remoteControl false
```

The sandbox runs Claude Code with `--dangerously-skip-permissions`, so whoever
is signed in to that claude.ai account can run anything the sandbox can —
which is the sandbox's own limits: the allow-listed egress and the
`l1em1on1-claude` GitHub token.

## Context7 API key

`sbx` keeps its own copy of the key; the Docker MCP Toolkit's can't be reused.

The kit's `credential@1` entry takes its value from sbx's secret store,
matched by `service:`. Here that is `context7`. It cannot read host environment variables or
files, so an exported `CONTEXT7_API_KEY` on the host does nothing
([credential@1](https://github.com/docker/sandbox-kit-spec/blob/main/docs/spec/capabilities/com.docker.sandbox/credential@1.md)).

`../sandbox.sh` asks for the key (from the [Context7 dashboard](https://context7.com/dashboard))
with a hidden prompt the first time and stores it with `sbx secret set
context7`, piped on stdin. Later runs reuse the stored secret without asking.
To rotate it, `../sandbox.sh --set-secret context7` asks for the new key,
replaces the stored one, and exits. Store the raw `ctx7sk-...` key — the kit's `format: Bearer
%s` adds the prefix.

### How the key reaches Context7

The key stays on the host. `kits/context7/context7.yaml` declares it `proxyManaged`,
so inside the sandbox `CONTEXT7_API_KEY` holds a sentinel, not the key. Claude
Code's Context7 plugin sends `Authorization: ${CONTEXT7_API_KEY}` to
`https://mcp.context7.com/mcp`, Codex sends `Bearer ${CONTEXT7_API_KEY}`, and
the sandbox proxy sets that header to `Bearer <real key>` on the way out. A shell inside the sandbox cannot read the
key, and neither can anything the agent runs.

The kit's `network-policy@1` allows `mcp.context7.com` at runtime, because
sandbox egress denies by default. Without it, tool calls would fail at the
proxy rather than at Context7. The claude-setup kit allows `github.com` while
install hooks run, because the plugins' marketplace is a git repository.

### A leftover `set-custom` secret

The key is a kit credential, not an `sbx secret set-custom` one: a kit keeps the
wiring in the repo, where `set-custom` is declared by hand on each machine and
takes the value as an argument, so it lands in shell history.
Don't combine the two: both set `CONTEXT7_API_KEY` in the sandbox and would
fight over it. A custom secret left over from an earlier setup can be found
with `sbx secret ls` and removed with `sbx secret rm --placeholder <value>`.

## GitHub access

The `github` kit lets the agent read and update issues with `gh`, and push
branches with `git`. Its `credential@1` entry uses sbx's built-in `github`
service secret, which the proxy sets as `Authorization: Bearer <token>` on
requests to `github.com` and `api.github.com`
([credentials](https://docs.docker.com/ai/sandboxes/configuration/credentials/)).
The token never enters the container. Bearer on `github.com` too, for `git`.

The agent works as its own GitHub account, **`l1em1on1-claude`**, a
collaborator with write access to this repo and nothing else. Its token is
entered by hand exactly like the Context7 key: `../sandbox.sh` asks for it
(hidden) when none is stored, and pipes it to `sbx secret set github` on
stdin. A stored token is never asked for again; to replace it, run
`../sandbox.sh --set-secret github`.

Create the token signed in as `l1em1on1-claude`, at
[github.com/settings/tokens](https://github.com/settings/tokens):

- **Classic**, with the scopes `repo`, `workflow` and `read:org`
  (`workflow` is needed to push changes under `.github/workflows/`, and
  `gh pr edit` fails without `read:org`). A fine-grained token can't reach
  this repo, which the account only collaborates on.
- **Expiration:** set one. When it lapses, `gh` and `git push` start failing
  with 401; run `../sandbox.sh --set-secret github` and paste a new token.

**Never store your own token** (for example `sbx secret set github -t
"$(gh auth token)"`, which a generic sandbox hint suggests for a failed
push): `gh auth token` prints *your* login, so every PR the agent opens is
then yours, and GitHub won't let you approve your own PR. Check with `gh api user --jq .login` inside the
sandbox: it must print `l1em1on1-claude`. The proxy supplies credentials on the request, so `gh auth status` alone can be misleading. Check repository write access with `gh api repos/l1em1on1/social-tennis --jq .permissions.push`. A true result does not guarantee permission to change settings or push to a protected branch.

Pair the account with a ruleset on `main` that
requires a PR with a code owner's approval (Repository admin in the bypass list), so the
agent can open PRs but only you merge them.

Commits are authored and committed as `l1em1on1-claude`
(`356328941+l1em1on1-claude@users.noreply.github.com`) through the kit's
`GIT_AUTHOR_*` / `GIT_COMMITTER_*` environment variables, set by four args
with `env:`.

Two gaps the kit closes:

- **`gh` refuses to run without a token in its environment**, even though the
  proxy rewrites the `Authorization` header anyway. The credential names
  `GH_TOKEN`, so sbx sets it to a sentinel, which is enough.
- **SSH to GitHub is blocked** — the policy denies `github.com:22` — and this
  repo's `origin` is `git@github.com:...`. The kit's install step adds
  `url.https://github.com/.insteadOf git@github.com:` to the agent's *global*
  git config, so pushes go over HTTPS. The repo's own `.git/config` is shared
  with the host through the bind mount and stays on SSH.

## NuGet restore

`csharp-ls` resolves NuGet packages and sibling projects from each project's
`obj/project.assets.json`. Without egress to nuget.org, `dotnet restore` fails
with `NU1301 ... 403 (Forbidden)` and the C# language server can still parse
files but flags every package type (`WebApplicationFactory`, `Fact`, `Assert`)
as missing. The `nuget` kit allows `api.nuget.org`, which serves both the
service index and the package downloads.

**Restores for the language servers are automatic (#121).** A `SessionStart`
hook (`.claude/hooks/lsp-restore.sh`, registered in `.claude/settings.json`)
keeps them current:

- `dotnet` (synchronous, seconds once the package cache is warm): runs
  `dotnet restore api/SocialTennis.slnx` when a project's
  `obj/project.assets.json` is missing, older than its project file or
  `api/Directory.Build.props`, or written for another checkout path, or when
  a package listed in `obj/project.nuget.cache` is gone from
  `~/.nuget/packages`. That is the case after `sbx rm` and a new sandbox:
  `obj/` is on the bind mount and survives, the package cache doesn't. After a
  project's packages change, it updates `packages.lock.json` too: commit that
  with them.
- `npm` (async, about two minutes on the bind mount): runs
  `npm ci --ignore-scripts --no-bin-links` in `web/` when `node_modules` is
  missing or older than `package-lock.json` (`--no-bin-links`).

Both are no-ops where `dotnet`/`npm` isn't installed, and log to
`/tmp/social-tennis-lsp-restore.log`. A worktree made through
`.claude/hooks/worktree-create.sh` gets the same two restores: dotnet's before
the hook returns, npm's in the background.

**Container builds don't touch it**. Compose's .NET services set `SOCIAL_TENNIS_CONTAINER_BUILD=true`, which
`api/Directory.Build.props` turns into `obj/container/` and `bin/container/`,
so a test run in Docker no longer overwrites the language server's restore.

If C# lookups still report every package type missing (`Fact`, `Assert`,
`WebApplicationFactory`), csharp-ls loaded the solution before a first-ever
restore finished: run `/reload-plugins`, or start a new session.

## Checking installed kits

Inside either sandbox run `bash .sbx/check-kits.sh` from the repo root.
It checks the recorded kit trees against the fetched main and uses
`git ls-remote` to confirm freshness. It leaves the checkout and sandbox
alone. Exit 0 means the recorded kits match, 1 means they differ, 2 means
unknown (including older Codex sandboxes, `--any-kits` or missing tools),
and 3 means fetch with `git fetch origin main` and retry. The offline
`--cached` mode skips the remote check. A match covers only recorded kits.

On the host, only the owner decides whether to recreate. Check
`git worktree list`, save changes in each worktree and push any sandbox-only
branches first. Preserve notes outside the sandbox. Keep the paired sandbox
intact while testing a separately named replacement with its own checkout.
Create it from an up-to-date main without `--any-kits` so it gets a record.
Note the original name, agent and host workspace path before removal.
Sign in and pair the replacement afresh, verify remote access and only then
retire the old one. Never copy credentials into the checkout.

## Launcher checks

From the repo root, exercise the standalone launcher with simulated host
commands. This checks the launcher without creating a sandbox or signing in.

```bash
docker compose run --rm -T --no-deps -v "$PWD:/project:ro" -w /project api-tests bash -c 'bash .sbx/test-codex.sh && bash .sbx/test-kits.sh'
```
