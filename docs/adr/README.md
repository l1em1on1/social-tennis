# Decisions

One line per ADR, by area. All are accepted; a note says where a later one replaced part of it. Add a new ADR's line here.

## The app and where it lives

- [ADR-0001](0001-split-stack-nextjs-bff-dotnet-api.md): Split stack: Next.js BFF + ASP.NET Core Web API.
- [ADR-0002](0002-single-repo-web-and-api-folders.md): Single repo, not split repos, for web and api. Replaced for when CI runs by [ADR-0029](0029-ci-checks-that-always-report-and-review-on-request.md).
- [ADR-0005](0005-local-dev-via-docker-compose.md): Local dev: full suite runnable via Docker.
- [ADR-0033](0033-one-app-for-every-environment-stand-ins-are-separate-services.md): One app for every environment: stand-ins are separate services, reached by address.
- [ADR-0041](0041-the-migrations-start-again-from-one-initialcreate.md): The migrations start again from one InitialCreate.
- [ADR-0019](0019-poc-hosting-azure-container-apps-neon.md): The PoC is hosted on Azure Container Apps and Neon, scaled to zero. Replaced for email and the domain by [ADR-0020](0020-email-azure-communication-services-cloudflare-dns.md) and [ADR-0021](0021-app-served-at-its-own-domain-azure-managed-certificate.md).
- [ADR-0020](0020-email-azure-communication-services-cloudflare-dns.md): Sign-in emails are sent by Azure Communication Services, from a domain whose DNS is in Cloudflare.
- [ADR-0021](0021-app-served-at-its-own-domain-azure-managed-certificate.md): The app is served at its own domain, with a certificate Azure manages.
- [ADR-0028](0028-releases-publish-on-merge-deploy-by-approval-and-digest.md): Releases: images published on merge, deployed by an approved Terraform run, pinned by digest.

## Clubs, people and access

- [ADR-0003](0003-multi-club-design-now-build-later.md): Multi-club: design the schema now, build enforcement later. Replaced for managers by [ADR-0034](0034-managers-belong-to-a-club.md).
- [ADR-0034](0034-managers-belong-to-a-club.md): Managers belong to a Club, and Leagues have their own managers. Replaced for the roles someone can hold at once by [ADR-0038](0038-socials-are-weekly-series-run-by-social-managers.md).
- [ADR-0022](0022-first-admin-from-configuration-roles-on-the-user.md): The first Admin comes from configuration, and roles are flags on the User. Replaced for managers by [ADR-0034](0034-managers-belong-to-a-club.md).
- [ADR-0032](0032-a-shared-club-join-link-lets-a-player-ask-to-join.md): A shared Club join link lets a Player ask to join.
- [ADR-0007](0007-player-rating-manual-default-1.md): Player Rating: manually entered, defaults to 1; derivation from results deferred. Replaced for what Level is and who sets both by [ADR-0038](0038-socials-are-weekly-series-run-by-social-managers.md), and for how a Rating is set and worked out by [ADR-0044](0044-rating-is-worked-out-from-results-in-each-club.md).
- [ADR-0044](0044-rating-is-worked-out-from-results-in-each-club.md): Rating is worked out from results, in each Club.
- [ADR-0004](0004-v1-auth-magic-link-oauth-goal.md): v1 auth: email/SMS magic link; OAuth/OIDC as a pluggable future goal.
- [ADR-0026](0026-sign-in-and-sessions.md): Sign-in and sessions: opaque hashed tokens, a link redeemed by a button, limits per client and per address.
- [ADR-0024](0024-privacy-defaults.md): Privacy: standard defaults for a small UK club app. Replaced for a Former player's Rating by [ADR-0044](0044-rating-is-worked-out-from-results-in-each-club.md).

## Leagues

- [ADR-0013](0013-divisional-is-a-ladder-of-fixed-size-divisions.md): Divisional Leagues are a ladder of fixed-size Divisions. Replaced for Singles and Doubles by [ADR-0031](0031-divisions-hold-a-league-set-number-of-teams-and-everyone-plays-everyone.md).
- [ADR-0031](0031-divisions-hold-a-league-set-number-of-teams-and-everyone-plays-everyone.md): Divisions hold a League-set number of Teams, everyone in one plays everyone, and the ladder has no Bye.
- [ADR-0030](0030-the-ladder-is-stored-as-places-per-stage.md): A Stage's ladder is stored as ordered places, each with its Division.
- [ADR-0036](0036-a-foursomes-player-is-a-team-of-one-and-a-side-holds-two.md): A Foursomes Player is a Team of one, and a Side can hold two.
- [ADR-0035](0035-a-league-ranks-its-standings-standard-or-by-bonus-points.md): A League ranks its Standings Standard, or by Bonus points.
- [ADR-0008](0008-league-score-agreement-protocol.md): League Scores settle by player vote; Manager only on deadlock; Socials exempt.
- [ADR-0018](0018-optimistic-concurrency-on-scores.md): Score edits use optimistic concurrency; a stale edit is rejected, not merged.
- [ADR-0016](0016-time-and-deadlines.md): Dates are calendar dates in the Club's time zone; instants are UTC; the clock is injected. Replaced for how scheduled work runs by [ADR-0019](0019-poc-hosting-azure-container-apps-neon.md).

## Socials, courts and notifications

- [ADR-0038](0038-socials-are-weekly-series-run-by-social-managers.md): Socials are weekly series, run by Social managers, with a draw per session. Replaced for courts by [ADR-0039](0039-clubs-have-courts-and-socials-pick-theirs.md), for a closed court's refusal by [ADR-0045](0045-a-courts-closures-tell-managers-and-change-no-week.md), and for whose Rating it is by [ADR-0044](0044-rating-is-worked-out-from-results-in-each-club.md).
- [ADR-0039](0039-clubs-have-courts-and-socials-pick-theirs.md): Clubs have courts, and Socials pick theirs. Replaced for a closed court by [ADR-0045](0045-a-courts-closures-tell-managers-and-change-no-week.md).
- [ADR-0045](0045-a-courts-closures-tell-managers-and-change-no-week.md): A court's closures tell its managers, and change no week.
- [ADR-0006](0006-clubspark-court-availability-deferred.md): Court availability via ClubSpark API deferred to a later phase. Replaced for Socials by [ADR-0039](0039-clubs-have-courts-and-socials-pick-theirs.md).
- [ADR-0040](0040-notifications-are-raised-queued-and-delivered-by-channels.md): Notifications are raised by features, queued, and delivered by channels.

## The API

- [ADR-0010](0010-endpoint-structure-class-per-endpoint.md): API endpoints are one static class per endpoint. Replaced for validation by [ADR-0011](0011-fluentvalidation-for-request-validation.md).
- [ADR-0011](0011-fluentvalidation-for-request-validation.md): Request validation uses FluentValidation, declared inside the request contract.
- [ADR-0012](0012-list-endpoints-return-an-envelope.md): List endpoints return an envelope, not a bare array.
- [ADR-0017](0017-api-errors-and-deny-by-default-authorization.md): The API denies by default, and business-rule failures are ProblemDetails with a fixed status vocabulary. Replaced for managers by [ADR-0034](0034-managers-belong-to-a-club.md).

## The web app

- [ADR-0014](0014-frontend-foundation-tokens-owned-components-playwright.md): Frontend foundation: design tokens, owned components, MSW, Playwright E2E. Replaced for where the mock runs by [ADR-0033](0033-one-app-for-every-environment-stand-ins-are-separate-services.md), and for how server actions are tested by [ADR-0042](0042-writes-go-through-one-module-refusals-travel-in-the-url-stories-run-the-real-actions.md).
- [ADR-0042](0042-writes-go-through-one-module-refusals-travel-in-the-url-stories-run-the-real-actions.md): Writes go through one module: forms work without script, refusals keep the API's type in the URL, and stories run the real actions.
- [ADR-0009](0009-msw-for-web-api-mocking.md): Web app can mock API content with MSW (JavaScript mocking service). Replaced for where the mock runs by [ADR-0033](0033-one-app-for-every-environment-stand-ins-are-separate-services.md).
- [ADR-0027](0027-browser-hardening-csp-and-headers.md): Browser hardening: a nonce-based CSP and static security headers.
- [ADR-0037](0037-prettier-formats-the-web-code.md): Prettier formats the web code.

## Checks, and how we work

- [ADR-0015](0015-chromatic-visual-review-from-playwright-e2e.md): Visual review with Chromatic, captured from the Playwright E2E suite.
- [ADR-0029](0029-ci-checks-that-always-report-and-review-on-request.md): CI: checks that always report, pinned by digest and SHA, and Claude's review on request.
- [ADR-0043](0043-clean-code-rules-in-this-repos-words.md): Clean-code rules, in this repo's words, chosen from examples.
- [ADR-0025](0025-agent-sandbox-kits-proxy-credentials-remote-control.md): The agents' sandbox: v3 kits, credentials held by the proxy, Remote Control from a server in the sandbox.
