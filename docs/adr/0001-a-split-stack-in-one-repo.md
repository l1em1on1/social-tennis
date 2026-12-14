---
status: accepted
---

# A split stack in one repo

The app needed a backend and a mobile-first UI. The owner has deep .NET experience and little of Next.js as a backend, and wants an API that a native client or another system could use later.

## Decision

- **Two apps.** `web/` is a Next.js app that renders the UI and acts as a backend-for-frontend (BFF). `api/` is an ASP.NET Core API over Postgres, and owns the domain and its rules.
- **The browser only talks to the BFF.** The API publishes no port. So CORS never arises, and the session never reaches script in the browser (ADR-0004).
- **The API is the source of the contract.** Its OpenAPI document generates the web's TypeScript client, and the generated schema is committed, so CI fails when the two drift (`docs/architecture.md`, "Contract pipeline").
- **One repository, two top-level folders.** A change to the contract and the client code that follows it land in one commit, and there is one issue tracker. No monorepo tool: a .NET solution and an npm project share no build graph.

## Turned down

- **One Next.js full-stack app.** Simpler to run, but the backend would be in the less familiar stack, with no clean API boundary.
- **Two repositories.** A contract change would need two pull requests kept in step.

## Consequences

- A rule lives in the API. Where the web previews one, it keeps a copy that names the API's (`docs/architecture.md`, "Where each feature lives").
- The web needs a BFF layer and a generated client, which one full-stack app would not.
