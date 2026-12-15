# Decisions

An ADR records a crucial architectural decision: one that is costly to reverse, and that the code alone can't explain. There are few, on purpose.

- **An ADR says what is true now.** When a decision changes, edit its ADR to match, in the same pull request. No amendment notes and no dates: git keeps the history.
- **Everything else has another home.** A feature's rule is in the code and its doc comments. A domain term is in [`CONTEXT.md`](../../CONTEXT.md). How the parts fit, and a convention that spans files, is in [`docs/architecture.md`](../architecture.md) or [`docs/agents/`](../agents/). A schema change is its migration.
- **A new ADR is the owner's call.** Ask before adding one, and add its line here.

## The app and where it runs

- [ADR-0001](0001-a-split-stack-in-one-repo.md): A split stack in one repo.
- [ADR-0005](0005-every-build-runs-in-docker-compose.md): Every build runs in Docker compose.
- [ADR-0019](0019-hosting-email-and-the-domain.md): Hosting, email and the domain.
- [ADR-0028](0028-ci-and-releases.md): CI and releases.

## People and their data

- [ADR-0003](0003-clubs-roles-and-who-may-do-what.md): Clubs, roles and who may do what.
- [ADR-0004](0004-sign-in-sessions-and-browser-hardening.md): Sign-in, sessions and browser hardening.
- [ADR-0024](0024-privacy-defaults.md): Privacy defaults.

## The API

- [ADR-0010](0010-api-conventions.md): API conventions: a class per endpoint, validation, list envelopes.
- [ADR-0017](0017-api-errors-and-deny-by-default-authorization.md): API errors and deny-by-default authorization.
- [ADR-0018](0018-concurrency-advisory-locks-and-row-versions.md): Concurrency: advisory locks and row versions.
- [ADR-0016](0016-time-and-deadlines.md): Time and deadlines.
- [ADR-0040](0040-notifications-raised-queued-delivered-by-channels.md): Notifications: raised, queued, delivered by channels.

## The web app and its tests

- [ADR-0014](0014-frontend-foundation-tokens-and-owned-components.md): Frontend foundation: tokens and owned components.
- [ADR-0042](0042-the-webs-writes-go-through-one-module.md): The web's writes go through one module.
- [ADR-0009](0009-testing-one-app-mocks-playwright-visual-review.md): Testing: one app for every environment, mocks, Playwright and visual review.

The numbers have gaps: an ADR keeps its number for good, and the ones that are gone were feature rules and tooling notes, now in the homes above.
