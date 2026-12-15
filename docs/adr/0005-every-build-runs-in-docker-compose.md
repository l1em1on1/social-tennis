---
status: accepted
---

# Every build runs in Docker compose

The stack is two toolchains and a database. Installing them on each machine drifts, and a build that passes on one fails on another.

## Decision

- **The host has Docker and an editor, and nothing else.** No .NET SDK, Node, npm or EF tooling is assumed there.
- **Every build, test, migration, package install and codegen is a compose service,** run as `docker compose run --rm <service> <command>`. Every README command, script and CI step is written that way. A bare `dotnet` or `npm` is a bug.
- **One compose file is the truth for the topology.** Overlays change how a service runs, never what it is (`docs/architecture.md`, "Runtime configurations").
- **CI runs the same images and commands** as a person does locally.
- **Agents work in a Docker Sandbox** (`sandbox.sh`, `.sbx/README.md`), which carries the toolchain for the language servers only. Their builds and tests are still compose runs, on the sandbox's own Docker daemon.

## Turned down

- **A Dev Container for editing.** It pinned the same tools a second time, and its restores overwrote the sandbox's. People edit on the host, and the dev overlay reloads on save.

## Consequences

- A person's editor runs on the host, outside the containers. The language servers agents use are in the sandbox.
- A new tool arrives as an image or a compose service, pinned where it is used (`docs/architecture.md`, "Pins").
