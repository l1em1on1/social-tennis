---
status: accepted
---

# Testing: one app for every environment, mocks, Playwright and visual review

Tests are only worth trusting when they run what ships. The seams, and what each one runs, are in `docs/architecture.md`, "Testing seam".

## Decision

- **The API is tested over HTTP against a real Postgres.** No mocked repository and no in-memory provider. Logic that needs no `DbContext` may be unit-tested directly.
- **The web app is one image, built one way,** in every environment. It never asks which one it is in: what differs is settings read at run time, and an ESLint rule keeps `NODE_ENV`, mock flags and mocking code out of `src/`, but for one read in `proxy.ts`, for the CSP in development.
- **A stand-in is a separate service, reached by address.** The mock API (`web/mock-api/`) is MSW handlers typed by the generated schema, behind a plain HTTP server. Pointing `API_URL` at it is the whole switch.
- **The mock holds fixed data and repeats no rule.** It answers reads from one fixed world and refuses writes. Behaviour is tested against the real API only.
- **Playwright is the web's test seam,** against the production image, in two projects: `real` tests what the app does, over the real API; `mock` looks at each screen in each state, over the fixed world. Accessibility (axe) is checked along the way.
- **A test arranges through the real API, as the persona who would have,** and clicks only through what it asserts. The app has no test-only endpoint.
- **Visual review is Chromatic's.** Screens are snapshotted from the `mock` project, so every snapshot is of fixed data. Components are snapshotted from Storybook, in light. Every story is also checked with axe, in light and dark.
- **A visual change is reviewed, not failed.** Chromatic's checks are required, and the owner accepts or rejects what changed.

## Turned down

- **MSW inside the app behind a flag.** The tests then ran a different build from the one shipped.
- **No mock, with snapshots from the real API.** Fixed dates would need a test clock inside the API, which is test-only code in production.
- **A mock that follows the API's rules.** Every rule was written twice.
- **A seeding endpoint, or writing rows straight to the database.** The first is test-only code in the app; the second skips the API's rules and ties tests to its tables.
- **Playwright's own screenshots.** Baseline images would live in the repository, and a diff would be read as files in a pull request.
- **Component tests as the main seam.** Server components and server actions do most of the work, and stories reach the actions (ADR-0042).

## Consequences

- A new screen or state for review goes into the fixture (`web/mock-api/fixture.ts`) with a test in the `mock` project. A new component comes with a story.
- Chromatic's snapshots are a paid allowance, so nothing is sent unless it asks: a story with `disableSnapshot: false`, a page test with `PICTURED`. One picture for each look, not for each wording. It's the phone's width. A story whose layout changes on a computer can ask for `wide` as well, or for only `wide` by turning `light` off (`web/.storybook/modes.ts`). The rest are still opened, checked and tested. Choosing one spends snapshots on every build, so add it only for a look nothing else shows. When they're published is set in `.github/workflows/web.yml`, with the reasons beside it.
