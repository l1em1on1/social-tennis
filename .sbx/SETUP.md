# Docker Sandboxes: first-time setup

The steps to take once on a host, in order, before `./sandbox.sh` first runs.
`README.md` beside this file explains each part in depth: this is the
checklist, and it names the section to read.

## 1. sbx and Docker

Install Docker and sbx 0.51 or later
([Get started](https://docs.docker.com/ai/sandboxes/get-started/)).
`../sandbox.sh` checks the version.

## 2. The network policy

Sandboxes reach only what a policy allows. Set the host's default once:

```bash
sbx policy init balanced
```

`balanced` denies by default, allows common development services, and asks
before anything else
([Start from a preset](https://docs.docker.com/ai/governance/local/#start-from-a-preset)).
`sbx run` asks for a preset the first time if none is set; this sets it
without asking.

On top of that, **each kit allows what it needs**, in its `network-policy@1`.
Read the kit's `.yaml` for its list:

| Kit | Allows |
|---|---|
| `kits/toolchain/` | Debian's packages while it installs, and npm and PyPI |
| `kits/context7/` | the Context7 MCP server |
| `kits/github/` | github.com and its API, over HTTPS |
| `kits/nuget/` | nuget.org |
| `kits/claude-setup/` | github.com while it installs, for the plugin marketplace |
| `kits/codex-setup/` | chatgpt.com and auth.openai.com, for a ChatGPT-plan sign-in |

A kit's rules are attached when the sandbox is **created**. A sandbox made
before a kit gained a rule doesn't have it: recreate the sandbox
(`README.md`, "Running"), or allow the domain for that sandbox by hand. For
example, a Codex sandbox made before #571 needs:

```bash
sbx policy allow network --sandbox social-tennis-codex chatgpt.com,auth.openai.com
```

**When something is blocked**, the agent sees a 403 whose body says why. On
the host:

```bash
sbx policy log                          # what was blocked, and by which rule
sbx policy ls                           # the rules in force
sbx policy approval ls                  # requests waiting for your answer
sbx policy approval respond <id> --option <option>
sbx policy allow network --sandbox <name> <domain>   # one sandbox
sbx policy allow network <domain>                    # every sandbox
```

Prefer `--sandbox`. When the sandbox needs a domain for good, add it to the
kit that needs it as well, so a recreated sandbox has it and the reason is
written down beside it.

## 3. Secrets

Each is global, for every sandbox. `../sandbox.sh` asks for any that's
missing.

```bash
sbx secret set github             # the l1em1on1-claude account's classic token (README, "GitHub access")
sbx secret set context7           # the raw key (README, "Context7 API key")
sbx secret set openai --oauth     # Codex only: your ChatGPT plan (README, "Codex")
```

On a remote server, the ChatGPT sign-in returns to `localhost:1455`, so first
forward that port from the machine whose browser you use:
`ssh -N -L 1455:127.0.0.1:1455 <user>@<server>`.

## 4. Two clones

Keep a clone for yourself that the sandbox never mounts, and run
`sandbox.sh` from it, naming the agent's checkout (`README.md`, "Running",
"Two clones"):

```bash
./sandbox.sh --workspace <the agent's checkout>                # Claude Code
./sandbox.sh --agent codex --workspace <the agent's checkout>  # Codex
```

## 5. After the first run

- **Claude Code:** Remote Control is on; install the boot service to have the
  sandbox start with the host (`README.md`, "Remote Control").
- **Codex:** trust RTK's hook with `/hooks` on the first session, and pair a
  device for Remote Control with
  `sbx exec -it social-tennis-codex codex remote-control pair`
  (`README.md`, "Codex").
- **Ports:** a service in the sandbox is reachable from the host only once
  published: `sbx port publish <name> <host port>:<sandbox port>`.
