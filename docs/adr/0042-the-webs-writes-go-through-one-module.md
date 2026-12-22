---
status: accepted
---

# The web's writes go through one module

Every server action used to repeat the same steps: call the API, tolerate a lost race, refresh, redirect. A refusal reached its page as strings renamed by hand at each hop, and Storybook replaced the actions with stand-ins, so only the e2e suite reached any of it. The mechanism is in `docs/architecture.md`, "Writes".

## Decision

- **One module, `web/src/lib/writes/`, sends every write, triages the API's reply and lands it:** the refresh, the redirect, and the notice.
- **The app requires JavaScript.** Use native controls where they fit and keep any built-in behaviour that works without JavaScript. Interactive features can rely on React.
- **Plain forms redirect.** A plain form posts to its server action and comes back by redirect. Only a form that must keep what was typed holds the reply in its own state.
- **A refusal travels in the URL, with the API's code.** One query parameter names a slot on the page and a code. The code is the API's refusal code (ADR-0017), or one of the few the web names itself.
- **A page declares its slots' words beside itself,** and actions land on those declarations. A code with no words doesn't compile, and a code a slot doesn't declare shows nothing.
- **The triage's order is fixed, in one place** (`writes/core.ts`, which is pure). An action declares only what it tolerates and where it lands.
- **Stories run the real server actions.** Storybook swaps the one seam, the client that carries the session (`lib/api/server.ts`), for a scripted one. So every way a write can go is tested without the e2e stack.

## Turned down

- **A separate interface for browsers without JavaScript.** The owner revised this decision on 2026-12-22 after reviewing #606. Maintaining two versions of a score editor or a member list would duplicate controls, validation paths and tests.
- **Holding every reply in the form's state.** Every form would need script and a client component, and a refusal would be gone on reload.
- **A parameter name and renamed codes for each page.** Three hops kept in step by hand, and a code could exist without words.
- **Stand-ins for the actions in Storybook.** A hand-kept copy of every action that tested none of them.
- **The mock API answering the stories.** A second seam, matched by URL, not by the call the action makes.
- **Unit tests of the triage in another runner.** The stories reach every branch through the real actions, in the runner CI already has.

## Consequences

- Test the supported workflow with JavaScript enabled. A slow page load must never turn a user's choice into a different submission. Keep server validation and privacy protections in place even when client code has yet to run.
- A new write is an action that calls the module, and a line in its page's notices if it can be refused.
- The few actions that don't go through the module are named in `docs/architecture.md`, "Writes".
- The scripted client and the stories are kept out of the production image (`web/.dockerignore`).
