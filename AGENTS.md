# For agents

The project's rules are in `CLAUDE.md` and the documents it links to. Read it first.

## Code Review Rules

Report only what you've checked against the code: what goes wrong, and the input or state that causes it.

### Treat as P1

- **Access:** an endpoint that lets someone see or change what isn't theirs. Its policy, or the check in its handler, decides (`docs/agents/api-endpoints.md`, "Authorization"; ADR-0003).
- **Personal data:** an email address, a Rating or a Player's free days reaching someone the privacy notice doesn't list (`web/src/app/privacy/page.tsx`, ADR-0024). New data kept about a person, with no change to the notice.
- **Migrations:** one that loses data, or that the version still serving can't run on (`docs/architecture.md`, "Release flow").
- **Races:** two requests at once breaking a rule that a lock or a unique index should keep (`docs/agents/clean-code.md`, "Concurrency").
- **Dates and times:** the clock read other than through `TimeProvider`, or a time zone moving a calendar date to another day (ADR-0016).
- **The web's writes:** a server action that calls the API other than through `web/src/lib/writes/`, or a form that no longer works without script (ADR-0042).
- **Tests:** behaviour that changed, with no test that would fail without the change.

### Lower

The clean-code rules in `docs/agents/clean-code.md`, on the lines the pull request adds or changes.

### Leave out

- What CI checks: formatting, lint, types, and the generated API client.
- Generated files: `web/src/lib/api/schema.d.ts`, `api/src/SocialTennis.Api/Migrations/*.Designer.cs` and its snapshot, and the package lock files.

### In public

The repository and its pull requests are public. For a security problem that's already on `main`, say what to change, never how it could be used.
