# For agents

The project's rules are in `CLAUDE.md` and the documents it links to. Read it first.

## Code Review Rules

Report only what you've checked against the code: what goes wrong, and the input or state that causes it.

### Treat as P1

- **Access:** an endpoint that lets someone see or change what isn't theirs. Its policy, or the check in its handler, decides (`docs/agents/api-endpoints.md`, "Authorization"; ADR-0034).
- **Personal data:** an email address, a Rating or a Player's free days reaching someone ADR-0024 doesn't list, or a log. New data kept about a person, with no change to the privacy notice and ADR-0024.
- **Migrations:** one that loses data, or that the version of the app before it can't run on. That version runs until the new one is up, and a rollback doesn't undo a migration.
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
