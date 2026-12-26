# Architecture

> **Maintenance contract**: this document maps the system *as built*, and a change to its shape updates it in the same commit (`AGENTS.md`, "Docs point to the source"). It names the file that holds a fact rather than copying it. If a diagram here disagrees with the code, the document is wrong: fix it with the change that made it wrong.

Technical documentation for the system as built. The **domain** lives in [CONTEXT.md](../CONTEXT.md), the few **crucial decisions and their reasons** in [docs/adr/](adr/README.md), the **plan** in the [GitHub issues](https://github.com/l1em1on1/social-tennis/issues) (#1 is the spec; the rest are tracer-bullet tickets, grouped by milestone). This file documents the *mechanism*: what runs where, and how the pieces talk.

## System topology

Three services under one Docker Compose project (ADR-0001, ADR-0005). The browser only ever reaches the Next.js BFF; the API has **no published port** and is reachable solely on the compose-internal network. CORS never arises, and auth tokens stay server-side.

```mermaid
flowchart LR
    B[Browser<br/>mobile-first UI]

    subgraph compose ["Docker Compose network"]
        W["web — Next.js 16 BFF<br/>server components + typed client<br/>:3000 (published)"]
        A["api — ASP.NET Core (.NET 10)<br/>minimal API + EF Core<br/>:8080 (internal only)"]
        P[("postgres 18<br/>volume: pgdata")]
    end

    B -->|HTTP :3000| W
    W -->|"openapi-fetch (server-side)<br/>http://api:8080"| A
    A -->|"Npgsql / EF Core"| P
```

## Request flow

Signed-in pages are **server components**, rendered per request (`force-dynamic` on the `(app)` layout, whose comment says why). They call the API from the server with the generated client that carries the session, `apiWithSession()` (`src/lib/api/server.ts`), and no route-handler hop between (Next.js docs, "Backend for Frontend": a server component fetches from the source). `getViewer()` (`src/lib/viewer/`) reads the User and their Players once per request, for the shell layout and any page that asks.

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as web (Next.js server)
    participant A as api (ASP.NET Core)
    participant P as Postgres

    B->>W: GET /
    W->>A: GET http://api:8080/auth/me and /players (getViewer, shell layout),<br/>and /notifications/unread-count (the bell)
    A-->>W: 200 { userId, email, admin, manages, managesClub, managesSocials },<br/>{ players: [{ id, name, gender, clubs }], page } and { unread }
    W->>A: GET /players/{id}/games and /socials (the page, apiWithSession, typed)
    A->>P: SELECT ... (EF Core)
    P-->>A: rows
    A-->>W: 200 JSON { leagues, standingIn, page } and { clubs, page }
    W-->>B: HTML (server-rendered)
    Note over B,A: The browser never talks to the api service
```

### Writes: one module sends, triages and lands them (ADR-0042)

The app requires JavaScript. Forms use native HTML where it fits, and interactive controls can rely on React (ADR-0042). A form's write is a server action in `lib/actions/`, one `"use server"` file per area (Players, Clubs, Admin, Past results, Leagues, Games, Socials, Notifications). Such a file may export only async functions, so nothing re-exports them: an importer names the area's file. Every action that writes sends it through `lib/writes/`, except signing out and acting as another Player. Signing in has actions of its own, inline: asking for the email and trying its code in `app/login/page.tsx`, which answer in the form, and the link's in `app/auth/verify/page.tsx`, which lands on `/login?error=…` when it fails. `writes/index.ts` says which sender each kind of form or call uses, and `writes/core.ts`, pure, holds the triage and the notices. What ties them together:

- **One seam.** A write is one call on `apiWithSession()`, which stories swap for a scripted client ("Testing seam").
- **The triage's order is fixed** (`outcomeOf`, `writes/core.ts`, which says how each lands): a 2xx; a 401, to sign in, as `getViewer` sends a page load; what a `useActionState` form shows itself; a 409 the action declares already so; the action's refusal rules, in order; a 404 or another lost race; any other 409; anything else, to the error page.
- **A notice is one query parameter,** `?notice=<slot>.<code>`, beside any query the page needs for itself. Its code is the API's `type` (ADR-0017), or one of the web's own where the API's answer has none, and a code that is neither doesn't compile ("Contract pipeline").
- **One write sends a file:** a Club's Past results (`lib/actions/past-results.ts`), as a multipart form, the API's only one. The API keeps what it read as a preview, which the page reads back after the redirect, so the Admin can review and save the results without uploading the file twice.
- **A page declares its own slots' words,** in a `notices.ts` beside it (`.tsx` where the words carry markup), and the actions land on those declarations, so a code can't be sent that has no words. A slot two pages show is declared once, beside its form in `components/` or beside one of the pages. The one notice no page declares is the module's own, `pageNotices` (`writes/core.ts`), which the app's layout shows above any page.

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as web: unpairTeam (server action)
    participant M as lib/writes
    participant A as api
    participant G as web: the League's Manager page
    B->>S: POST the form
    S->>M: write(send, { refused: teamNotices…on(409, "conflict") })
    M->>A: DELETE /leagues/{id}/teams/{id} (apiWithSession)
    A-->>M: 409 { type: "on-the-ladder" }
    M-->>B: redirect /manage/leagues/{id}?notice=teams.on-the-ladder
    B->>G: GET /manage/leagues/{id}?notice=teams.on-the-ladder
    Note over G: LeagueRefusal: teamNotices.read(query) → "They're on the ladder"
```

## Authentication

Passwordless magic-link login, with the session held as an **opaque, revocable API credential** (ADR-0004); logout is a row update and takes effect immediately.

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as web (BFF)
    participant A as api
    participant P as Postgres
    participant M as Mail provider

    B->>W: submit email on /login (from a Club join link: /login?join=code)
    W->>A: POST /auth/magic-link { email, join? }<br/>X-Client-Address: right-most X-Forwarded-For
    A->>A: per-client limit, then the ceiling (429)
    A->>P: under the address's quota? store the hashes of the link token,<br/>the request key and the code, email, expiry
    A->>M: IEmailSender sends the sign-in email<br/>(dev: written to the log)
    A-->>W: 202 { request key, expiresAt } (no user enumeration), or 503 if the email wasn't accepted
    W-->>B: page asking for the code + HttpOnly cookie with the request key
    M-->>B: email with a code and the link (…&join=code when there is one)
    B->>W: GET /auth/verify?token=…
    W-->>B: page with a "Sign in" button (redeems nothing)
    B->>W: POST (server action) { token }
    W->>A: POST /auth/sessions { token }
    Note over B,A: or, on /login, the code: POST /auth/sessions/code { request keys, code },<br/>a few tries only
    A->>P: token unused + unexpired? mark used, create the User if new, create session (hashed)
    A-->>W: 200 { session token, expiresAt }
    W-->>B: redirect to / (or /join/code) + HttpOnly session cookie (__Host-st_session over https)
    B->>W: any page
    W->>A: Authorization: Bearer session token
    Note over B,W: Browser holds only the HttpOnly cookie —<br/>never sees an API credential it can read
```

### Where each part lives

Each part says in its own file what it does, its limits, and its settings and their defaults.

| Part | API | Web | Reasons |
|---|---|---|---|
| Asking for a link: the limits, the address's quota | `Features/Auth/RequestMagicLink.cs`; `Authentication/ClientAddress.cs`, `MagicLinkCeiling.cs`; the per-client limiter in `Program.cs` | `src/app/login/`, `src/lib/client-address.ts` | ADR-0004 |
| Redeeming it: used once, a User for a new address, the session | `Features/Auth/RedeemMagicLink.cs`, `RedeemSignInCode.cs`, `SignIn.cs`; `Authentication/SignInCodes.cs`, `UserAccounts.cs`, `Tokens.cs` | `src/app/auth/verify/`, `src/app/login/`, `src/lib/start-session.ts`, `sign-in-requests.ts` | ADR-0004, ADR-0024 |
| The session on every call, and logging out | `Authentication/SessionTokenAuthenticationHandler.cs`, `Features/Auth/Logout.cs` | `src/lib/session.ts`, `src/lib/api/server.ts`, `logout` in `src/lib/actions/players.ts` | ADR-0004 |
| The sign-in email | `Authentication/IMagicLinkSender.cs`, `Email/` | | ADR-0019, ADR-0040 |
| The browser's hardening: the CSP and the other headers | | `src/proxy.ts`, `src/lib/security-headers.ts`, `next.config.ts`; `e2e/security-headers.spec.ts`, `csp-injection.spec.ts` | ADR-0004 |
| Settings | `Authentication/AuthOptions.cs`, `Email/EmailOptions.cs`, `appsettings.json`; overridden in `docker-compose.yml` and `infra/modules/compute/main.tf` | `PUBLIC_BASE_URL`, set in the same two | |
| A second way in, later | `Domain/ExternalLogin.cs`: no provider yet | | ADR-0004 |

What ties them together:

- **The browser never holds a credential it can read.** The session is an HttpOnly cookie, and `apiWithSession()` (`src/lib/api/server.ts`) is the one place that sends it to the API, as a Bearer token. Links and sessions are stored only as hashes (`Authentication/Tokens.cs`).
- **Two gates.** `src/proxy.ts` sends a visitor with no session cookie to `/login`, except on the few public pages it names, and only checks that the cookie is there. It lets a server action's call through without one, for the API to refuse. The API checks the session on every call, and its 401 sends a page load (`getViewer`, `src/lib/viewer/`) or a write (`src/lib/writes/`) back to sign in.
- **Deny by default** (ADR-0017). The fallback policy in `Access/AccessServiceCollectionExtensions.cs` requires a session on every API endpoint, so one open to anyone says `AllowAnonymous()` where it is mapped. `OpenApiContractTests` holds the list of the contract's anonymous operations, and fails on any other that answers without a session.
- **The browser's address crosses to the API in one header.** The API sees only the BFF, so the login action sends the right-most `X-Forwarded-For` entry (`src/lib/client-address.ts`) as `X-Client-Address`, the only header the API reads it from (`Authentication/ClientAddress.cs`). The limits on asking for a link go in the diagram's order: per client, then across every client (both 429), then the address's quota (the usual 202, and no email).
- **The public address is `PUBLIC_BASE_URL`** (ADR-0004). The proxy builds its redirect to `/login` from it (`publicUrl()`), and whether it is https, never `NODE_ENV`, decides the cookie's `Secure` flag and `__Host-` name, HSTS and `upgrade-insecure-requests` (`secureCookies()`, `src/lib/session.ts`).
- **One way out for email.** `IMagicLinkSender` writes the sign-in email with `EmailTemplate` and hands it to `IEmailSender`, which every email goes through, notifications too (below). `Email:Provider` alone picks who carries it (`Email/EmailServiceCollectionExtensions.cs`), and the tests put a capturing sender in its place (`AuthTestFactory.cs`).
- **An id is a UUID before it goes into an API path** (`isId`, `src/lib/ids.ts`; ADR-0004), whether it came from a form or the URL.

## Errors, health and time

`Program.cs` wires each of these, with its reasons beside it.

- **Every error has a ProblemDetails body** (ADR-0017): an unhandled exception, and a status with no body of its own, such as the 401 from authorization or the rate limiter's 429.
- **Two health endpoints, both anonymous.** `/health` says the process is up and never touches the database, so a probe every few seconds doesn't keep Neon awake (ADR-0019): Azure's probes ask it, and so does web's own `/health` ("Deployment"). `/health/ready` adds migrated and able to reach Postgres: compose's healthcheck for the api (`HealthProbe.cs`) and the e2e suite's global setup wait for it.
- **Logs are one JSON object per line outside Development,** with the scopes that carry each request's path and trace id. In Azure they land in Log Analytics, where the saved queries in `infra/modules/compute` read them (README, "Finding an error"). `LoggingTests` holds what a log line must never carry.
- **One clock** (ADR-0016). `TimeProvider` is registered once, and nothing in the API reads the system clock, so a test can stand either side of a deadline.

## Notifications

Feature code tells Users what happened through one seam, and knows nothing of channels, providers, switches or delivery. ADR-0040 gives the reasons, and #360 plans the channels and the queue service beyond it.

`Notifications:Routes` in `api/src/SocialTennis.Api/appsettings.json` controls each notification by its record name. For each channel (`Email`, `InApp`, `Push`), only an explicit `true` permits delivery. Set a flag to `false` to block that channel. Change the file and redeploy, or override one flag in the API environment and restart. For example, `Notifications__Routes__GameDateAgreed__Push=false` blocks push for agreed dates. Renaming a notification record changes its route key. Rename the matching configuration entry and any environment overrides in the same release.

Only a registered channel can deliver. See `AddNotifications` for the available channels. An unavailable or failed channel never enables a different channel. Push goes only to the devices a User turned on, and only when the deployment has a signing key (README, "Push notifications"). Sign-in uses `IMagicLinkSender` directly and ignores these settings.

The diagram shows the path when game-date email is explicitly enabled.

```mermaid
sequenceDiagram
    participant H as Handler (ArrangeGame)
    participant N as Notifier
    participant Q as INotificationQueue<br/>(InProcessNotificationQueue)
    participant D as NotificationDispatcher<br/>(own scope, background)
    participant P as Postgres
    participant M as INotificationComposer<br/>(GameDateAgreedComposer)
    participant C as INotificationChannel<br/>(InAppChannel, EmailChannel, PushChannel)
    participant E as IEmailSender
    participant S as the browsers' push services

    H->>P: save the action, commit
    H->>N: Raise(GameDateAgreed, audience: Players, their Club, raised by User)
    N->>Q: Enqueue (returns at once, never throws)
    H-->>H: 204 to the caller
    Q->>D: one at a time, after the request
    D->>D: Select permitted registered channels (disabled or none → stop)
    D->>P: Players still in the Club → their Users, each once, not the one who raised it, none switched off
    D->>M: ComposeAsync(notification), the composer for its type
    M->>P: the Game's details
    M-->>D: NotificationMessage: title, lines, link, calendar file
    D->>C: DeliverAsync(message, recipients), each selected channel in turn
    C->>P: in the app: kept for each User, in place of the last about the same thing
    C->>E: by email: EmailTemplate, one per User, the file attached
    C->>S: by push: the lock-screen line and the link, encrypted for each device
    S-->>C: gone → the device is deleted
    Note over D,C: a failure is logged; the other channels and Users still go
```

### Where each part lives

Each part says in its own file what it does and its limits.

| Part | API | Web |
|---|---|---|
| Raising one: what happened, and who it's for | `Notifications/Notifier.cs`, `Notification.cs` | |
| Carrying it, and what the first queue doesn't do yet | `Notifications/INotificationQueue.cs`, `InProcessNotificationQueue.cs` | |
| Who hears, and what they're told | `Notifications/NotificationDispatcher.cs`, `INotificationComposer.cs`, `NotificationMessage.cs`, `NotificationSubject.cs` | |
| Telling them by email | `Notifications/INotificationChannel.cs`, `EmailChannel.cs`; `Email/EmailTemplate.cs`, `IEmailSender.cs` | |
| Telling them in the app: keeping it, reading it, marking it read | `Notifications/InAppChannel.cs`, `NotificationInbox.cs`; `Domain/UserNotification.cs`; `Features/Notifications/` | the bell, `src/components/shell/notification-bell.tsx`; `src/app/(app)/notifications/`, `src/components/notification-list.tsx`, `src/lib/actions/notifications.ts` |
| Telling them on their devices: what's sent, where to, and signing it | `Notifications/PushChannel.cs`, `PushServices.cs`, `PushOptions.cs`; `Domain/PushDevice.cs`; the `/device` routes in `Features/Notifications/` | `src/lib/push.ts`, the browser's half; `src/components/use-push-device.ts`, turning it on and off, for the switch in Profiles (`push-device-switch.tsx`) and the offer on Home (`push-offer-card.tsx`); `src/components/shell/push-device-keeper.tsx`, `src/components/log-out-form.tsx`; `public/sw.js`, which shows them |
| The switches: everyone's, each User's, and one for each group of kinds | `Notifications/NotificationOptions.cs`, `appsettings.json`; `Features/Notifications/`, `NotificationsOff` and `NotificationGroupsOff` in `Domain/User.cs`; the groups, `Domain/NotificationGroups.cs` | `src/components/notification-switch.tsx`, `src/lib/actions/notifications.ts` |
| A Game's Date agreed | raised by `Features/Games/ArrangeGame.cs`; `Notifications/GameDateAgreed.cs`, `GameDateAgreedComposer.cs`, `GameCalendarFile.cs` | `src/lib/calendar.ts` and `src/app/(app)/games/[gameId]/calendar/route.ts`, whose file `GameCalendarFile` matches line for line |
| A Game's Date cleared | raised by `Features/Games/ArrangeGame.cs`; `Notifications/GameDateCleared.cs`, `GameDateClearedComposer.cs`; what both kinds say of a Game, `GameNews.cs` | |
| A Game's Score entered or changed | raised by `Features/Games/SubmitScore.cs`, `RecordScore.cs`, `CorrectScore.cs` and `OverrideScore.cs`, through `GameScores.cs`; `Notifications/GameScored.cs`, `GameScoredComposer.cs` | |
| Named as a Substitute, or no longer needed | raised by `Features/Games/NameSubstitute.cs` and `RemoveSubstitute.cs`, and by `Features/Leagues/SwapPartner.cs`, whose new partner plays instead; `Notifications/SubstituteNamed.cs`, `SubstituteNotNeeded.cs` and their composers | |
| Invited to a Social | raised by `Features/Socials/InviteToSocial.cs`, and by `AddPlayerToSocialList.cs` for one not invited; `Notifications/SocialInvited.cs`, `SocialInvitedComposer.cs` | |
| A Social's week open for replies, and each User's switch for one Social | raised by `Jobs/TellOpenWeeksJob.cs`, and by `Features/Socials/OpenSocialSession.cs` for one opened early, through `WeekOpening.cs`; `Notifications/SocialWeekOpened.cs`, `SocialWeekOpenedComposer.cs`; `Features/Socials/SetSocialNotifications.cs`, `Domain/SocialMute.cs` | `src/components/notification-switch.tsx`, on the Social's page |
| A call for players for a Social's week | raised by `Features/Socials/CallForPlayers.cs`; `Notifications/SocialPlayersWanted.cs`, `SocialPlayersWantedComposer.cs`; it follows the same switch | `src/components/social-call.tsx` |
| A Social's week cancelled, or back on | raised by `Features/Socials/CancelSocialSession.cs` and `UncancelSocialSession.cs`, through `WeekCancellation.cs`; `Notifications/SocialWeekCancelled.cs`, `SocialWeekCancelledComposer.cs` | |
| New times for a Social's week | raised by `Features/Socials/UpdateSocialSession.cs` and `UpdateSocial.cs`, through `WeekTimes.cs`; `Notifications/SocialWeekMoved.cs`, `SocialWeekMovedComposer.cs` | |
| A place in a week's draw, or back to waiting | raised by `Features/Socials/MakeSocialDraw.cs`, `GiveSocialDrawPlace.cs` and `ReorderSocialList.cs`, through `DrawnPlaces.cs`; `Notifications/SocialPlaceGiven.cs`, `SocialPlaceLost.cs` and their composers; what both say, `SocialPlaceNews.cs` | |
| Taken off a week's list | raised by `Features/Socials/RemoveFromSocialList.cs`; `Notifications/SocialListTakenOff.cs`, `SocialListTakenOffComposer.cs` | |
| A week short of players | raised for those who run the Social (`Access/SocialRunners.cs`) by whatever takes a name off a week: `Features/Socials/ReplyToSocialSession.cs`, `RemoveFromSocialList.cs`, `UninviteFromSocial.cs` and `UpdateSocial.cs`, and `Accounts/AccountDeletion.cs`, through `SocialGaps.cs`; `Notifications/SocialGap.cs`, `SocialGapComposer.cs` | |
| Someone waiting to join a Club | raised by `Features/Clubs/JoinClub.cs` for those who run the Club, `Access/ClubManagers.cs`; `Notifications/ApprovalWaiting.cs`, `ApprovalWaitingComposer.cs` | |
| A Club's answer to someone who asked | raised by `Features/Clubs/ApproveClubMember.cs`, `InviteToClub.cs` and `AddClubPlayer.cs` and `Features/PastResults/ClaimUnclaimedPlayer.cs`, through `Membership/ClubAnswers.cs`, and by `Features/Clubs/RemoveClubMember.cs`; `Notifications/ClubJoinAnswered.cs`, `ClubJoinAnsweredComposer.cs` | |
| Someone asking to join a League, or to withdraw from it | raised by `Features/Leagues/AskToJoinLeague.cs` and `AskToWithdraw.cs` for those who run the League, `Access/LeagueRunners.cs`; `Notifications/LeagueRequestWaiting.cs`, `LeagueRequestWaitingComposer.cs` | |
| A League's answer to someone who asked to join, and to a partner let in with them | raised by `Features/Leagues/ApproveLeagueJoinRequest.cs`, `RejectLeagueJoinRequest.cs` and `AddLeagueParticipant.cs`; `Notifications/LeagueJoinAnswered.cs`, `LeagueJoinAnsweredComposer.cs` | |
| A League's answer to a request to withdraw | raised by `Features/Leagues/DecideWithdrawal.cs`, and by `WithdrawTeam.cs` for a Team that had asked; how long it stands, `Withdrawals.cs`; `Notifications/WithdrawalAnswered.cs`, `WithdrawalAnsweredComposer.cs` | |
| A League starting, or on to its next Stage | raised by `Features/Leagues/StartLeague.cs` and `CloseStage.cs`, and by `Jobs/AutoRollJob.cs`, through `StageNews.cs`; `Notifications/LeagueStageOpened.cs`, `LeagueStageOpenedComposer.cs` | |
| Registering each part | `Notifications/NotificationsServiceCollectionExtensions.cs` (`AddNotifications`) | |
| The tests | `NotificationsTests`, `NotificationComposersTests`, `GameCalendarFileTests` | |

What ties them together:

- **Raised after the commit, delivered after the request.** A handler raises once its transaction has committed, so nobody hears of a change that was rolled back, and `Raise` returns at once and never throws. The queue's background service delivers it later, in a scope of its own.
- **Decided at delivery, in one place.** The dispatcher checks the global switch and routes, then turns the audience into Users, as it delivers: those holding its Players still in its Club, those who run the Club, or those who run the Social (`Access/SocialRunners.cs`). So a switch turned off, or a Player who leaves the Club, stops what is queued too.
- **Kinds and channels meet only in `NotificationMessage`.** A composer writes what its kind says, the same for every channel, and a channel renders any message. So a new kind is a record, which names its group, its composer and a line in `AddNotifications`, raised by its handler after the commit (`NotificationComposersTests` fails on a kind with no composer). Register a channel there and select its delivery key. A new kind needs an explicit route before anyone hears about it.
- **In the app, a User reads their own that still hold,** as they were worded when sent. Each is linked to the Game, invitation, week or membership it's about and is deleted with it, and `NotificationInbox` leaves out those that stopped being true another way. So a feature that changes a Game or a Social needn't know of them; only `ArrangeGame`, `Substitutions`, `WeekNews`, `DrawnPlaces`, `SocialList` and `WeekTimes` do, taking back those about the old Date, of a stand-in that's changed, about the week before it was off, on or at a new time, of a place that's changed hands, of being off a list they're on again, or of a court short by a singles setting that's changed. `PurgeInactiveAccountsJob` deletes the old ones.
- **Email goes the sign-in email's way** ("Authentication"): `EmailChannel` writes with `EmailTemplate` and sends through `IEmailSender`, so `Email:Provider` picks who carries both.
- **A device belongs to a session,** which is one browser's, so "this device" needs no id: turning it off and signing out delete the session's own. Someone who signs in again has a new session, so the web gives the API the browser's subscription again each time the app opens (`push-device-keeper.tsx`), and ends one that someone else left there. It stays on when the session merely expires, since the people who don't open the app are the ones push is for. A push therefore says only the message's `LockScreen` line, which names nobody.
- **A scheduled job's are delivered as it ends.** A job starts no hosted service, so `Program.cs` empties the queue once the job is done (`InProcessNotificationQueue`, ADR-0040). A job has only the settings `modules/compute` gives it: the phone key among them.

## Web app shell

The web UI is built on one foundation (ADR-0014), so a feature adds screens, not plumbing. Each part says what it is in its own file. What holds across them:

- **Tokens only.** Screens colour with the semantic tokens in `src/app/globals.css`, which clears Tailwind's default palette, so a raw colour utility doesn't exist. The fonts are set in `src/app/layout.tsx`; together they are the Hard court look.
- **Owned primitives.** Screens build from `src/components/ui/`, and every interaction shows it's working: a form with a server action submits through `SubmitButton` (`SubmitIconButton` on a list row), a link shaped like a button is a `ButtonLink`, a list's row that opens something is a `LinkRow`, one with icon buttons an `ActionRow`, one waiting for a yes or no a `RequestRow`, a setting that saves at a tap is a `SwitchForm`, what can't simply be undone asks first in a `ConfirmSheet` (`RemoveSheet` for a row), a page another opened starts with its `BackLink`, a link on its own line is a `TextLink`, and the navigation uses `LinkPending`. Each shows a Spinner until the action, or the next page, is done. Tap targets are at least 44px (ADR-0014).
- **On a phone's Home Screen it opens as an app,** without the browser's bars: `src/app/manifest.ts`, with its icons in `public/icons/` and `src/app/apple-icon.png`. Its service worker, `public/sw.js`, shows notifications, and a page that waits while the app is waking. It caches nothing, so nothing works offline.
- **One shell.** The `(app)` route group's layout holds the header, the navigation (`components/shell/`), the notifications bell and the "Playing as" switcher. Content is a phone's width below `md` and up to `max-w-5xl` above it, where pages lay out in columns; forms and pages about one thing stay a centred column (`components/shell/page-column.tsx`). While the next page loads, the link tapped shows its `LinkPending`. Each segment catches with its `error.tsx`. `app/error.tsx` catches what the shell layout itself throws, since a segment's boundary sits inside its layout, and `app/not-found.tsx` also answers pages a role refuses.
- **The Acting Player** is the `st_player` cookie, set only by `switchActingPlayer` (`lib/actions/players.ts`) to a Player the User holds, and read by `getViewer()` (`lib/viewer/`), which falls back to the first Player.

### Where each feature lives

A feature's routes and who may call them are in its `<Feature>Endpoints.cs`, its refusals and rules in its handlers and their tests, its screens in their components, and its words in `CONTEXT.md`. Signing in and notifications have sections of their own, above.

| Feature | API | Web |
|---|---|---|
| Clubs: members, Level and Rating, joining, courts | `Features/Clubs/`, `Membership/` | `app/(app)/manage/clubs/`, `app/(app)/join/` |
| The Rating worked out from results: the nightly replay of a Club's games, and the Level changes it reads, each applied at once as it's saved; the Club's switch to it from Levels, and the one rule for which Rating counts; and each Social's own rating, from its games alone, by a set of numbers of its own | `Jobs/WorkOutRatingsJob.cs`; `Domain/RatingReplay.cs`, `RatingFormula.cs`, `LevelChange.cs`, `SocialRating.cs`; `Features/Clubs/SetClubMemberLevel.cs`, `SetClubRatingSwitch.cs`; `Membership/ClubRatings.cs` | `components/level-form.tsx`, `club-rating-switch.tsx`, `social-rating-card.tsx`, `social-list.tsx` |
| Past results: a Club's games from before it used the app, an Admin's to upload from the Club's spreadsheet, look over, save and remove; stored by name, each name tied at saving to the Player picked for it or to an unclaimed Player made for it (a membership with status `Unclaimed`, which `ClubMembers.Active` leaves out), the rest matched to members by name at each nightly run; a Club's managers list the unclaimed Players and give each to someone by email | `Features/PastResults/` (the spreadsheet's layout is `PastResultsWorkbook.cs`'s; `UnclaimedPlayers.cs`); `Domain/PastResult*.cs`, `PastResultNames.cs`; `Membership/ClubMembers.cs` (`Rated`); `Jobs/WorkOutRatingsJob.cs` | `app/(app)/admin/clubs/[clubId]/past-results/`, `components/past-results.tsx`; `app/(app)/manage/clubs/[clubId]/members/` |
| Players and their default times | `Features/Players/` | `app/(app)/profiles/` |
| Leagues: Teams, the start, the ladder and Standings, closing a Stage, moves, Withdrawal, the partner swap | `Features/Leagues/`; `Domain/Ladder.cs`, `Standings.cs`, `Relegation.cs` | `app/(app)/leagues/`, `app/(app)/manage/leagues/` |
| Games: Scores, who plays, Substitutes, arranging, corrections, settling | `Features/Games/`; `Domain/GameRules.cs`, `ScoreRules.cs`, `GameLineup.cs` | `app/(app)/games/` |
| Home | `Features/Leagues/GetPlayerGames.cs`, and the Socials reads | `app/(app)/page.tsx` |
| Socials: weeks, replies, the list, the draw, scores, invitations | `Features/Socials/`; `Domain/SocialWeeks.cs`, `SocialPlaces.cs`, `SocialDraw.cs`, `SocialRounds.cs` | `app/(app)/socials/`, `app/(app)/manage/socials/` |
| Roles and Admin | `Access/`, `Features/Users/`, the role routes in `Features/Clubs/` | `app/(app)/admin/`, `app/(app)/manage/` |

What ties them together:

- **Rights are the API's.** Each response says what the caller may do with what it returns (`canManage`, `runsClub`, `canScore`, a Game's operations), and the pages read that and never work out rights themselves. `Access/ManagerAccess.cs` decides them (ADR-0017, ADR-0003): the named policies on the routing tables ask it, and so do the handlers whose routes are for a League's Players as well as its managers.
- **Refusals reach the page in its URL** (ADR-0042; "Writes", above).
- **Where the web previews a rule, it keeps a copy of the API's, and each names the other:** a Score's rules (`lib/score.ts`, `Domain/ScoreRules.cs`), where each Team goes at a close (`relegate` in `lib/league.ts`, `Domain/Relegation.cs`), a week's places (`placesOf` in `lib/social.ts`, `Domain/SocialPlaces.cs`), a Game's calendar file (`lib/calendar.ts`, `Notifications/GameCalendarFile.cs`), the League setup form (`components/league-setup-form.tsx`, `CreateLeagueRequest.Validator`), and the close screen's checks on replacements (`components/stage-close-form.tsx`, `StageClose.CloseAsync`). Change one, change the other.
- **One ladder build.** `StageLadder.BuildAsync` builds the ladder for its page, the close screen, the close itself, the auto-roll job and Home, so they all rank alike, by the League's Standings mode. Its `awaiting` (Games nobody scored, ties that decide who moves, partners leaving at the close) is what holds a close up, and what the held-up banner, the To do card, the close screen and Home show.
- **Who played is kept with each Score** (`GamesPlayed`), so the ladder, Home and the Game show a Team as it was when the Game was played, after a Substitute or a partner swap.
- **Social Games are stored apart from League Games.** A League Game belongs to a Stage and a Division, its Sides are Teams and its Score follows the League's format. A Social Game is places in a draw for one round, with two numbers for a score. One table would make every League query filter Socials out, and most columns nullable.
- **A Social's weeks and a week's places are worked out on read; its draw follows the list on write.** A week has a row only once it has something of its own, and nothing runs in the background. The draw's places are saved, since only what its managers did says who has which: someone leaving leaves theirs empty until a manager fills it.
- **Locks** (ADR-0018). Every advisory lock is in `Data/AdvisoryLocks.cs`, and the class that takes one says what it protects. A League's results lock puts its Game writes, the close and a Manager's move in turn. Locks taken together go in one order, which `AdvisoryLocks.cs` gives, so none deadlocks against another.
- **One way to sort a list:** tap to pick and tap where it goes, or drag, with a save per change (`components/ui/drag-sort.tsx`, `pick-bar.tsx`). A League's start ladder and a Social week's list share it, and the draw swaps two names by the same tap to pick.

### One app for every environment, and the mock API (ADR-0009)

The web app is the same code and the same image everywhere. It never asks which environment it is in, and what differs comes from its settings (`API_URL`, `PUBLIC_BASE_URL`, `PRIVACY_*`). The first two it can't run without: the server checks them as it starts, and stops if one is missing (`src/instrumentation.ts`). An ESLint rule holds `src/` and `next.config.ts` to that: no `NODE_ENV` or `MOCK_API`, and no import of MSW or the mock. The one exception is `proxy.ts`, which allows `eval` in the Content-Security-Policy under `next dev` only.

The mock API is a server of its own, `web/mock-api/`, which answers reads from a fixed world, as the real API would for the User signed in, and changes nothing. All API calls happen server-side in the BFF, so pointing `API_URL` at it is the whole switch.

```mermaid
flowchart LR
    PAGES["web: server components /<br/>route handlers / actions"] -->|"fetch API_URL"| WHICH{{"API_URL"}}
    WHICH -->|"http://api:8080<br/>(production, web, web-e2e)"| API["api"]
    WHICH -->|"http://mock-api:8080<br/>(web-mock; web alone in dev)"| SRV["mock-api<br/>server.ts: node:http + MSW getResponse"]
    SRV --> H["handlers.ts<br/>openapi-msw, typed by schema.d.ts"]
```

- **Served by MSW's `getResponse`** over Node's `http`, bundled into one file by esbuild (`mock-api/Dockerfile`, built from `web/` with an ignore file of its own). It publishes no port and is in neither the release nor the infrastructure. `web/.dockerignore` keeps it out of the web image's build, and CI's `build` job checks that image for it.
- **Typed handlers.** `createOpenApiHttp<paths>` rejects a path, body, or status the contract doesn't declare. The one untyped handler is `/health`, which isn't in the contract, so that web's own `/health` runs for real.
- **A gap fails loudly.** A read with no handler, or a handler that throws, is logged and its connection dropped, so the page's fetch fails rather than seeing an answer the API never gave. Every write but signing in and out answers 501 `fixed-data`, except marking notifications read: their page sends that by itself, so it answers as if it had worked, and changes nothing.
- **It doesn't check who asks.** Who may see what is the API's rule, tested against it (ADR-0009): a read the API would refuse the caller gets the fixture's answer. Where the fixture's own state would make the API refuse, it refuses as the API does (`handlers.ts`). With no session, `/auth/me` and `/notifications/preference` are a 401: signing in is the mock's own job.
- **Sign-in links and the code** go to its log (`[mock-api] Sign-in link: …`), as the real API's `Log` email provider writes them.
- **Mock auth** accepts any magic-link token and keeps it base64url-encoded in the session token. When the token is an email address, the session is that User's. `mock-api/fixture.ts` is the whole world: its header lists who can sign in and what each sees, and its day is fixed (`FIXTURE_TODAY`).
- **The privacy notice** (`src/app/privacy/page.tsx`, ADR-0024) takes its controller and contact address from `PRIVACY_CONTROLLER` and `PRIVACY_CONTACT_EMAIL` (`src/lib/privacy.ts`). Production's address is a repository variable that Terraform passes on (`privacy_contact_email`), and the plan fails without it.

## Contract pipeline

The API is the source of truth for the contract (ADR-0001). Types flow one way, C# → TypeScript, and the generated schema is **committed**, so the client-drift job regenerates it and fails on any diff.

```mermaid
flowchart LR
    CS["C# endpoints<br/>api/src/SocialTennis.Api"] --> DOC["OpenAPI document<br/>GET /openapi/v1.json<br/>(served unconditionally)"]
    DOC -->|"npm run api:generate<br/>(openapi-typescript, in-container)"| SCHEMA["web/src/lib/api/schema.d.ts<br/>(committed, reproducible)"]
    SCHEMA --> CLIENT["web/src/lib/api/server.ts, client.ts<br/>createClient&lt;paths&gt; (openapi-fetch)"]
    CLIENT --> PAGES["server components / server actions / route handlers"]
    SCHEMA --> WRITES["web/src/lib/writes/core.ts<br/>RefusalCode: the notices' codes"]
    SCHEMA --> MOCKS["web/mock-api/handlers.ts<br/>openapi-msw (typed mock API)"]
    SCHEMA --> E2E["web/e2e/support/api.ts<br/>createClient&lt;paths&gt; (openapi-fetch)<br/>the e2e suite's and the guides' calls"]
    SCHEMA -.->|"check.sh api-client: generate a copy + diff<br/>= drift check"| CI["CI: api.yml client-drift job"]
```

The document says what the API does, so the client's types can't disagree with it:

- **What the middleware answers,** not a handler: authorization's 401, 403 and 404, which `OpenApi/AuthorizationResponseTransformer` declares from the metadata the middleware reads.
- **A number is a JSON number:** the API doesn't read one written as text (`Program.cs`), so the schema types each integer `number`, never `number | string`, and the web converts only a form's text, where a write builds its request.
- **A refusal's code** (ADR-0017): a value of `Domain/RefusalCode`, sent through `Contracts/Refusals` and declared with `.ProducesRefusal()` (`OpenApi/ProducesRefusalExtensions`), so the client has every code as one union, and the web's notices are checked against it (ADR-0042).

`OpenApiContractTests` checks the document for what no type can express: list envelopes (ADR-0010), a 401 declared and answered by every operation it doesn't list as anonymous, every 409 a refusal, and no number that may also be a string.

## Repository layout

Each folder says what it is in its own files: a README where it has one, otherwise the names of what it holds. This is a map for finding your way, and the section named beside an entry says how that part fits.

```
/
├── AGENTS.md                   the rules every agent works by (Codex reads it), the docs they link to, and the review rules (both reviews read it)
├── CLAUDE.md                   imports AGENTS.md, and adds what only Claude Code has
├── CONTEXT.md                  the domain's words
├── docs/
│   ├── adr/                    the crucial decisions; README.md lists them, and says what earns one
│   ├── agents/                 how agents work here (AGENTS.md says when to read each)
│   ├── runbooks/               restoring the database
│   ├── ui/                     the how-to guides for members and managers, on GitHub Pages
│   └── *.md                    this map, and the tone of voice for words members read
├── docker-compose.yml          the stack, and its runners for tests, e2e and Storybook ("Runtime configurations")
├── docker-compose.dev.yml      the dev overlay
├── api/
│   ├── src/SocialTennis.Api/
│   │   ├── Program.cs          the wiring: services, middleware, and each feature's routes
│   │   ├── Features/           a folder per feature: a handler per endpoint, its routing table, Contracts/ (ADR-0010)
│   │   ├── Domain/             the entities, and the pure rules (the ladder, Standings, Scores, a Social's places and draw, the Rating's replay)
│   │   ├── Data/               TennisDbContext, and every advisory lock
│   │   ├── Jobs/               the scheduled jobs, each a command in the API image ("Deployment")
│   │   ├── Migrations/         one InitialCreate, then one per model change
│   │   └── …                   what crosses features, a folder each: Access/, Authentication/, Notifications/, Email/, OpenApi/, …
│   └── tests/                  IntegrationTests over HTTP on a real Postgres, UnitTests with no DbContext ("Testing seam")
├── web/
│   ├── src/
│   │   ├── app/                the routes: (app)/ is the signed-in shell ("Web app shell"); sign-in, the privacy notice and /health sit outside it
│   │   ├── components/         the screens' parts; ui/ the owned primitives, shell/ the shell's navigation and frame
│   │   ├── lib/                the BFF's code: api/ (the generated client), viewer/, writes/ ("Writes"), and each feature's rules and words
│   │   └── proxy.ts            the route gate and the security headers ("Authentication")
│   ├── mock-api/               the mock API ("Web app shell")
│   ├── e2e/                    the Playwright specs and support/; logic/ calls src/lib's pure functions; guide/ takes the how-to guides' pictures
│   └── .storybook/, storybook-tests/   Storybook, and its accessibility and drag checks ("Testing seam")
├── infra/                      Terraform for the PoC hosting, and the toolbox image it runs in ("Deployment")
├── scripts/                    the hosting and domain wizards, the fresh-database release, the restore drill, e2e, the web's settings check, the image scan, CI's untested lines
├── .github/                    the workflows ("CI", "Release flow"), the reviews' brief (review/), Dependabot, CODEOWNERS, CodeQL's model packs
├── sandbox.sh, .sbx/           the agents' Docker Sandbox ("Docker Sandbox")
├── .agents/skills/             the skills, for any agent
├── .claude/                    Claude Code's project settings, hooks, a link to each skill; worktrees/ (gitignored)
├── .rtk/                       RTK's filters for this repo
└── .vscode/                    the extensions to edit with on the host
```

## Runtime configurations

One compose file is the truth for topology; overlays change *how* services run, never *what* they are (ADR-0005: nothing on the host but Docker).

| | Base (`docker compose up`) | Dev overlay (`-f docker-compose.dev.yml`) | Docker Sandbox (`./sandbox.sh`) |
|---|---|---|---|
| api | Built image (`api/Dockerfile`: published, chiseled runtime) | SDK image + bind mount + `dotnet watch` | Language servers from the sbx `toolchain` kit; stack still via compose, on the sandbox's own Docker daemon |
| web | Built image (`web/Dockerfile`: standalone `server.js`) | Node image + bind mount + `next dev` | 〃 |
| postgres | Pinned image + `pgdata` volume | same | same |
| Use for | Prod-like verification | Day-to-day development (edit on the host, reload on save) | Agents; deny-by-default egress |

The dev overlay replaces api's and web's image, command, mounts and settings, and api's probe with them. Every service, profile and dependency stays the base file's. `postgres`, `api`, `mock-api` and the web services each declare a healthcheck, and each `depends_on` waits for one, so `up` brings the stack up in order. The API tests, the e2e suite and Storybook are profiles of the base file (`test`, `e2e`, `storybook`), so a plain `up` starts none of them. In the e2e profile, `web-e2e` and `web-mock` are the web image twice, one with its `API_URL` at the api and one at the mock API ("Web app shell"). Each worktree's `.env` names a compose project for it (`.claude/hooks/worktree-create.sh`), so its containers and volumes are its own. Each service's reasons, from its probe to its volumes, are comments beside it in the compose files and the Dockerfiles.

### Docker Sandbox

Where agents run: Claude Code or Codex CLI inside a [Docker Sandbox](https://docs.docker.com/ai/sandboxes/) (`sbx`), and it meets ADR-0005's rule (nothing on the host but Docker and `sbx`). Network egress is **deny-by-default**, and kit secrets stay on the host. Standalone Codex stores its native ChatGPT login inside the sandbox. The workspace is bind-mounted, so the sandbox edits the real repo. [`.sbx/README.md`](../.sbx/README.md) is the canonical reference for commands and setup. This section covers the mechanism; the files it names hold the details.

- **Kits.** The sandbox is sbx's built-in `claude` or `shell` agent plus v3 mixin kits in `.sbx/kits/`: five for any agent (`toolchain`, `context7`, `github`, `nuget`, `rtk`) and the agent's own setup kit, `claude-setup` (Claude Code's plugins and RTK hook) or `codex-setup` (Codex's MCP servers and RTK hook). A kit's descriptor, `<kit>.yaml`, declares capabilities: the egress it allows, a credential the proxy holds, install hooks, and instructions for the agent, which sbx writes into the sandbox's own `~/.claude/CLAUDE.md` or `~/.codex/AGENTS.md`. On `shell`, the `codex-standalone` kit provides the full CLI package before `codex-setup` runs. The `toolchain`, `rtk`, `codex-standalone` and `codex-setup` kits also have image content, which sbx builds and layers over the agent's image. The wiring lives in the repo. What each host does once (the network policy's default, the secret values, the two clones) is in [`.sbx/SETUP.md`](../.sbx/SETUP.md).
- **Credentials.** A kit's `credential@1` names a service in sbx's secret store on the host. Inside the sandbox its variable holds a sentinel, and the proxy puts the real value in the `Authorization` header of requests to the kit's domains.
- **`sandbox.sh`**, on the host, sets the sandbox up and keeps it running, and is safe to run again: it checks sbx's version, asks for any missing secret, creates the sandbox from `origin/main`'s kits if there is none, turns on sbx's Remote Control setting, starts the sandbox detached, updates Claude Code, starts a Remote Control server unless one is running, and attaches. `--agent codex` runs the standalone CLI on the shell agent. The CLI and daemon share the same sandbox-local ChatGPT device login, including when the service starts at boot. Kits attach only at creation, so a changed kit means `sbx rm` and a re-run. Its comments give each step's reasons, and `--help` its options. It runs from the owner's own clone, which the sandbox doesn't mount, and names the mounted checkout with `--workspace`. Starting at boot runs a copy installed outside both, which never creates a sandbox.
- **Hooks** (`.claude/settings.json`, `.claude/hooks/`), Claude Code's only: Codex has no LSP tool, and runs the worktree hook itself (`.sbx/README.md`, "Codex"). At session start, `lsp-restore.sh` restores what the language servers read, and `sandbox-check.sh` says when the sandbox lacks a plugin or `main`'s kits have moved on. `worktree-create.sh` gives a new worktree the same restores. They feed the language servers only: builds, tests and package changes stay in compose, whose .NET services build into `obj/container/`, so they never overwrite those restores (`api/Directory.Build.props`).

```mermaid
flowchart LR
    subgraph host ["Host"]
        S["sandbox.sh"] -->|"stdin"| SS[("sbx secret store<br/>github · context7")]
    end
    subgraph sbx ["Docker Sandbox: Claude or shell with project kits"]
        C["Claude Code or Codex<br/>GH_TOKEN=sentinel<br/>CONTEXT7_API_KEY=sentinel"]
        LOGIN["ChatGPT device login (Codex only)"] --> C
    end
    PX["sbx egress proxy<br/>deny-by-default allow-list"]
    C -->|"the model · Remote Control"| PX
    C -->|"gh / git over HTTPS"| PX
    C -->|"MCP"| PX
    C -->|"dotnet restore"| PX
    C -->|"Playwright MCP · Agent SDK"| PX
    SS -.->|"real value, injected<br/>into Authorization"| PX
    PX -->|"api.anthropic.com"| AN[Anthropic]
    PX -->|"chatgpt.com · auth.openai.com · releases.openai.com"| OA[OpenAI]
    PX -->|"github.com · api.github.com"| GH[GitHub]
    PX -->|"mcp.context7.com"| C7[Context7]
    PX -->|"api.nuget.org"| NG[NuGet]
    PX -->|"registry.npmjs.org · pypi.org<br/>files.pythonhosted.org"| PK[npm · PyPI]
```

## Deployment (PoC)

The PoC is hosted on Azure Container Apps with Neon for Postgres, both scaled to zero when idle (ADR-0019), and Terraform in `infra/` manages it, after the steps `scripts/setup-hosting.sh` walks a person through. The topology is the compose one with the database moved out: `web` is public, `api` has internal ingress only, and nothing else is exposed.

```mermaid
flowchart LR
    B[Browser]
    subgraph aca ["Azure Container Apps environment (UK South)"]
        W["web<br/>public ingress, https<br/>scales to zero"]
        A["api<br/>internal ingress only<br/>scales to zero"]
        J["the scheduled jobs<br/>api image, on a cron<br/>run and exit"]
        K["job-backup-database<br/>pg_dump, then upload<br/>nightly and before each deploy"]
    end
    S[("Backup storage<br/>Entra ID only")]
    N[("Neon Postgres<br/>free plan, suspends when idle")]
    G[["GHCR<br/>web and api images"]]
    L[["Log Analytics"]]
    M[["Azure Communication Services<br/>Email, sending as the club's domain"]]
    P[["Browsers' push services<br/>Apple, Google, Mozilla, Microsoft"]]
    C[["Cloudflare DNS (DNS only, but for www, a redirect)<br/>app address; SPF, DKIM, DMARC"]]

    B -->|"https://&lt;app_domain&gt;<br/>Azure-managed certificate"| W
    B -.->|"resolves the address"| C
    W -->|"https://api.internal.&lt;env domain&gt;<br/>https only"| A
    A -->|"TLS, direct endpoint"| N
    J -->|"TLS, direct endpoint"| N
    K -->|"pg_dump, TLS verify-full"| N
    K -->|"managed identity"| S
    G -.->|"image pull"| W & A & J
    W & A & J & K -.->|"logs"| L
    A -->|"sign-in and notification emails"| M
    A -->|"encrypted push notifications"| P
    M -.->|"verified against"| C
```

Each part says what it is in its own file: a module's header, a job's class, a workflow's header. What holds across them:

- **No probe wakes the database.** Once both apps have stopped and Neon has suspended, a visit wakes `web`, then `api`, which checks migrations as it starts, then Neon (ADR-0019). So Azure probes `api` on `/health`, which runs no checks, and `web` on `/login`, which calls nothing (`modules/compute`). Web's own `/health` (`web/src/app/health/route.ts`) asks the API's, so it answers 200 only when web reaches the API over production's address. The deploy's last step asks it, and so does `uptime.yml` between deploys, opening an issue when it fails; both allow for the cold start.
- **What sleeps can fail a request as it wakes.** A browser that has been here before waits on a page of its own until `/health` answers (`web/public/sw.js`). Web asks the API again when a read fails, and never a write (`web/src/lib/api/retry-reads.ts`). The API closes its idle database connections before Neon suspends and ends them (`modules/database`).
- **Work on a timer is a Container Apps Job,** since nothing runs all the time (ADR-0019). Each entry in `modules/compute`'s `local.jobs` starts the API image with `job <name>`, which runs that one job and exits, serving nothing and migrating nothing (`Jobs/JobRunner.cs`). The job's class says what it does, and its entry when. A job that works through Leagues, accounts or Clubs carries on past one that throws, then exits as failed (`Jobs/JobItems.cs`). Locally: README, "Run a scheduled job".
- **Backups.** Neon's free plan keeps a few hours of point-in-time history. A dump taken nightly and before each deploy is a second copy, kept longer and outside Neon (`modules/backup`, ADR-0019), and a deploy whose backup fails deploys nothing. The owner grants the job its role on the storage, once (README, "Backups"). Restoring from either, and the drill: `docs/runbooks/restore-database.md`.
- **The club's domain and its email** (ADR-0019) each take two deploys, with `scripts/setup-domain.sh` between them, as `modules/domain` and `modules/email` set out. Until then the app answers only at the address Azure assigns, which keeps answering after (Terraform output `default_url`), and the API logs sign-in links instead of sending them.
- **A deploy setting** is a secret of the `production-plan` and `production` environments, or a repository variable when it's public, never a repository secret (ADR-0028). It reaches Terraform through `deploy.yml`'s plan and apply jobs, the list in `infra/compose.yml` of what passes into the toolbox, and `infra/variables.tf`, so a new one is added to each. A local plan reads `infra/.env` instead, which `scripts/setup-hosting.sh` writes, but for the two API credentials, which are never in that file and come from the shell for the one command; a new credential is treated the same way (`infra/compose.yml`'s header).

### Terraform (`infra/`)

| Piece | Where | Reasons |
|---|---|---|
| The toolbox: Terraform and the Azure CLI in one image, and `fmt` with Terraform alone | `infra/Dockerfile`, `infra/compose.yml` | ADR-0005 |
| The resource group, the modules, the budget alert | `infra/main.tf`, `variables.tf`, `outputs.tf` | ADR-0019 |
| The Neon project | `modules/database` | ADR-0019 |
| Log Analytics and its saved queries, the environment, `web`, `api`, the scheduled jobs | `modules/compute` | ADR-0019 |
| The backup job, its identity and its storage | `modules/backup` | ADR-0019 |
| The app's address: DNS records, custom domain, certificate | `modules/domain` | ADR-0019 |
| Email: Communication Services and its DNS records | `modules/email` | ADR-0019 |
| The state's backend; the providers, their checksums, and how to change one | `versions.tf`, `.terraform.lock.hcl`, `init.sh` | |
| What a person sets up, against the real accounts | `scripts/setup-hosting.sh`, then `scripts/setup-domain.sh`; README, "Hosting" | ADR-0028 |

A pull request only checks the format and validates the configuration (`infra.yml`), with no cloud credentials. Planning and applying belong to the deploy workflow, on `main` only (ADR-0028).

### Release flow (`deploy.yml`)

```mermaid
flowchart LR
    M["merge to main<br/>that changes web/ or api/"] --> P["publish<br/>web and api images to GHCR<br/>tagged with the commit SHA"]
    D["Run workflow<br/>(default: newest published images)"] --> PL["plan<br/>environment: production-plan<br/>SHA on main? tag → digests<br/>terraform plan, printed to the log"]
    PL --> AP{{"approval<br/>environment: production"}}
    AP --> BK["backup<br/>run job-backup-database, wait<br/>(skip_backup skips)"]
    BK --> A["apply<br/>terraform apply, once more if it fails<br/>images by digest"]
    A --> C["check<br/>GET /health (web reaches api)"]
```

A release is a `terraform apply` with different images, so a change to the infrastructure takes the same path (ADR-0028, which gives the reason for each step). `deploy.yml`'s header and steps say what each job does, and `scripts/setup-hosting.sh` makes the two identities and the two environments its jobs run in.

- **Rollback** is the same run with an earlier published SHA, unless a migration has run since: the API only migrates up, so the version before can't be trusted on the newer schema. Going back past a migration means restoring the dump that release's deploy took as well, which loses what members have saved since (`docs/runbooks/restore-database.md`).
- **Migrations run when the new API starts,** not in the workflow. In single revision mode Azure keeps the version before serving until the new one is ready, so for a moment the old API runs on the new schema.
- **The release on an empty database,** after a reset of the migrations, is walked through by `scripts/release-fresh-database.sh`, which says why each step comes where it does.

## Database and migrations

**The API migrates the database as it starts** (`Program.cs`), so `docker compose up`, a test host and a deploy need no separate step, and a scheduled job migrates nothing. Hosts that start at once take turns under an advisory lock, on the database `Database:MigrationLockDatabase` names: `postgres` by default, and the app's own in production, where the role may not reach `postgres` (ADR-0019). The API runs one replica, and before it scales out, migrations become a scripted step (ADR-0019). What a migration means for a release and a rollback: "Release flow", above.

**One `InitialCreate`, then one per model change.** While the app has no users, the owner resets the migrations to one, made from the model, when they pile up, and the release empties production's database (`scripts/release-fresh-database.sh`). So the schema holds the model's defaults and no others, and SQL that inserts rows names every `NOT NULL` column (`UserAccounts.EnsureAsync`, the e2e suite's `admin.spec.ts`). The commands, to add a migration and to reset a database migrated before a reset: README, "Add a database migration" and "Reset the database".

## Testing seam

Four seams, each for what the others can't reach. Domain rules are tested at the API; the web's tests check what a screen shows and does, and what its own pure functions return (the `logic` project, below), a rule the API also holds among them.

- **The API, over HTTP against a real Postgres** (the spec's Testing Decisions, issue #1). Anything touching the database is tested this way: no mocked repositories, no in-memory provider.
- **Pure logic, as unit tests** (ADR-0009). Handlers and validators are directly callable, so logic with no `DbContext` may be tested in `SocialTennis.Api.UnitTests`. That project references no test host, so a test that needs the database can't live there, and a validator can't take a `DbContext` at all (ADR-0010).
- **The web, end to end** (ADR-0009). Playwright drives the production image, over the real API or the mock API's fixed world (ADR-0009). Each feature ticket adds its screen's happy path. The same runner calls the web's pure functions directly, with no page (the `logic` project).
- **Components, against a scripted API** (ADR-0042). Stories run the real server actions, so every way a write can go is reached without the e2e stack.

### The API (`api/tests/`)

```mermaid
flowchart LR
    T["api-tests (profile test)<br/>dotnet test in sdk:10.0"] -->|WebApplicationFactory&lt;Program&gt;| H["in-proc API host<br/>full Program.cs incl. migration"]
    H -->|Npgsql| DB[("postgres service<br/>database: tennis_test<br/>(tests that run a job: their own)")]
    T -->|direct call, no host| U["UnitTests<br/>pure logic only"]
```

- **The real host.** `AuthTestFactory` runs the real `Program.cs`, startup migration included, capturing email rather than sending it; its settings say what each is for. It works on `tennis_test` (compose's `api-tests`), apart from dev data. Test classes share it and run in parallel, except those that run a job, which works on every row there is: each of those has a database of its own (`OwnDatabase`).
- **The contract.** `OpenApiContractTests` asserts on the generated OpenAPI document, the wire surface itself, for rules no type can express (ADR-0010, ADR-0017).
- **Notifications** are off on the test hosts, and on in `NotificationsTests`, each test on a host of its own (ADR-0040).
- **Round trips.** `ScoreTests.DatabaseCommands` caps the commands the busiest reads send, and the rows a Social's reads take once it has run for years: only a page of its past weeks, a change to its settings, and its ending read weeks from long ago (`WeekRows`).
- **Migrations** have no tests while they can be reset. Once there's data to keep, one that changes data gets a test on a database of its own, taken to the migration before it and back up. Never on the shared test database: that is only ever at the latest, and with test classes running in parallel there, SQL that updates every matching row changes other tests' data mid-run.

### The web: Playwright E2E (ADR-0009)

The infra workflow tests the reset guard with a disposable worktree and simulated Docker commands. Before resetting the database in an agent sandbox, `scripts/e2e.sh` checks the effective Compose project against the worktree path and its `.env`, then pins the checked project for the run (see [local stack](agents/local-stack.md)).

```mermaid
flowchart LR
    E["e2e (profile e2e)<br/>mcr.microsoft.com/playwright<br/>npx playwright test"] -->|"project: mock<br/>(screens)"| WM["web-mock<br/>the web image"] --> MA["mock-api<br/>fixed data"]
    E -->|"project: real"| WE["web-e2e<br/>the web image"]
    WE --> A2["api"] --> DB2[("postgres: tennis")]
    E -->|"project: logic<br/>(no page, no stack)"| L["web/src/lib<br/>pure functions"]
    E -.->|"real logins: seed the<br/>magic-link token or code hash"| DB2
    E -->|"arranging, as the persona:<br/>typed client (openapi-fetch)"| A2
    E -->|"mock project:<br/>DOM archives"| AR[/"web/test-results/<br/>chromatic-archives"/]
    AR --> C["chromatic (profiles e2e, storybook)<br/>npx chromatic --playwright"] --> CH(["Chromatic<br/>visual review"])
```

`web/playwright.config.ts` says what each project runs, and against what. `web/e2e/support/` holds what the specs share, each file saying what it's for. What holds across them:

- **Two projects that open pages, one image.** `real` tests what the app does, against `web-e2e` over the real API and Postgres. `mock` looks at each screen in each state, as the person who sees it, against `web-mock` over the mock API's fixed world. Both are the production image (compose's e2e services).
- **Arranged through the API, as the persona who would have** (ADR-0009). A test clicks only through what it asserts, and asks `scenarios.ts` for the rest, through the one typed client (`api.ts`). The app has no test-only endpoint, so the suite writes to the database, through `database.ts`, only for what no API call can do: a sign-in link's token or code, in place of an inbox (`auth.ts`), Users with set creation times, for the order of the Admin's list (`admin.spec.ts`), and a Club's time zone and when someone asked or joined, for a Club whose day isn't UTC's (`scenarios.ts`, `leagues.spec.ts`).
- **A third project, `logic`, opens no page.** `e2e/logic/` calls `src/lib`'s pure functions directly: the words, dates and places they return, and the rules the web holds a copy of for its hints and previews (`score.ts`, `relegate`, `placesOf`, `closureOn`), with the API's unit tests' cases. Nothing ties the two tables together: a change to a rule on either side has to copy its cases across. Playwright is the runner because it's the one the web has (ADR-0009). Run alone, it needs no stack (`web/playwright.config.ts` has the command); a screen's behaviour still belongs to `real` and `mock`.
- **Visual review** (ADR-0009). Only the mock project's tests marked `PICTURED` are snapshotted (`e2e/support/chromatic.ts`), so every snapshot is of fixed data. The `chromatic` job in `.github/workflows/web.yml` publishes it with the stories; its comments say when it runs, what it accepts, and how a Dependabot PR passes.
- **Accessibility.** Specs check the pages they pass through with `e2e/support/axe.ts`.

### Components: Storybook

```mermaid
flowchart LR
    SB["storybook (profile storybook)<br/>own node_modules volume<br/>npm run build-storybook (--stats-json)"] --> ST[/"web/storybook-static<br/>+ preview-stats.json"/]
    ST --> AX["storybook<br/>npm run test-storybook<br/>axe on every story, light + dark<br/>drag after drag on the Social list"]
    ST --> C2["chromatic (profiles e2e, storybook)<br/>npx chromatic --storybook-build-dir --only-changed"] --> CH2(["Chromatic Storybook project<br/>light at 360px"])
```

`web/.storybook/` sets Storybook up. `web/storybook-tests/` checks the built stories, with `web/playwright.storybook.config.ts`, and needs no app. What holds across them:

- **Components have stories, beside them; pages don't.** The mock project looks at the pages instead (ADR-0009). The server actions' own stories are in `src/lib/*actions.stories.tsx`, one file per area: the forms that sit in a page rather than a component, and each write's round trip to the words its page shows.
- **The real server actions run** (ADR-0042). `preview.tsx` swaps the one seam, `src/lib/api/server.ts`, for `src/lib/api/__mocks__/`, whose files say how a story scripts the API's replies.
- **Every story is checked in light and dark** with the e2e suite's axe check: that is what holds the tokens to AA contrast (ADR-0014). It runs before the upload, so a failure holds the PR (`web.yml`'s `storybook` job).
- **Snapshots go to a second Chromatic project,** in `modes.ts`'s modes, and only for the stories that ask for one (`preview.tsx`) and that a change reaches (TurboSnap): the `chromatic` job's upload says how and why. `web/.dockerignore` keeps the stories and their mocks out of the app's image.

## CI

There are seven GitHub Actions workflows, and each says in its header what it does and why. The three that check a change, `api.yml` and `web.yml` (one per half of the repo, ADR-0001) and `infra.yml`, run on every pull request and every push to `main`. Their builds, tests and checks run in containers, with the same images and commands as local dev (ADR-0005):

```mermaid
flowchart LR
    subgraph apiwf ["api.yml"]
        T0["format<br/>check.sh api-format"]
        T1["integration-tests<br/>docker compose run --rm api-tests, with coverage<br/>+ list the changed lines no test reached"]
        T2["client-drift<br/>check.sh api-client: up api → generate client → diff"]
        T6["image-scan<br/>check.sh api-image: build<br/>→ scripts/scan-image.sh (Trivy)"]
    end
    subgraph webwf ["web.yml"]
        T5["lint<br/>check.sh web-lint: npm run lint (eslint)<br/>+ npm run dead-code (knip)<br/>+ npm run format:check (prettier)"]
        T3["build<br/>check.sh web-image: build<br/>+ assert no mock code in the image<br/>+ scripts/scan-image.sh (Trivy)<br/>then size of the browser files"]
        T4["e2e<br/>check.sh web-types: tsc over the specs, then the<br/>built image refuses to start without its settings<br/>(scripts/check-web-settings.sh), then<br/>docker compose --profile e2e run --rm e2e<br/>keeps the screens' archives (artifact)<br/>report uploaded on failure"]
        T7["storybook, when web/ changed<br/>build-storybook + tsc + axe on every story + the drags, in the storybook service<br/>keeps the build (artifact)"]
        T9["chromatic, after e2e and storybook pass, not on Dependabot PRs<br/>on a PR: waits for approval (chromatic-review)<br/>chromatic --ci --playwright; chromatic --ci --storybook-build-dir --only-changed"]
        T10["chromatic-skip, when changed paths finds nothing that can change a picture<br/>chromatic --ci --skip, for both projects"]
        T11["ui-tests-dependabot, on a Dependabot PR, after storybook passes or is skipped<br/>reports both UI Tests checks as not run"]
        T4 & T7 --> T9
        T7 --> T11
    end
    subgraph infrawf ["infra.yml"]
        T8["validate<br/>check.sh pins, script-tests,<br/>terraform-format, terraform-validate"]
    end
    subgraph reviewwf ["review.yml"]
        R1["review<br/>Claude reads the PR and comments"]
    end
    BR[/".github/review/brief.md<br/>Actions review context and reporting"/] -.-> R1
    PR["Pull request / push to main<br/>each workflow's changed paths job decides what runs"] --> apiwf & webwf & infrawf
    LBL["claude-review label on a PR"] --> reviewwf
```

### Where each part lives

| What | Where | Reasons |
|---|---|---|
| The checks, job by job | `.github/workflows/api.yml`, `web.yml`, `infra.yml` | ADR-0028 |
| CI's checks, run locally | `scripts/check.sh` | #597 |
| Claude's review on request, and its one-time setup | `.github/workflows/review.yml` | ADR-0028 |
| Review criteria and Actions reporting | [Code Review Rules](../AGENTS.md#code-review-rules) and `.github/review/brief.md` | #557 |
| The how-to guides, on GitHub Pages | `.github/workflows/pages.yml` | |
| Releases, and the uptime check | `deploy.yml`, `uptime.yml`: "Deployment (PoC)", above | |
| The image scan, and the findings it accepts | `scripts/scan-image.sh`, `.trivyignore.yaml` | |
| The changed lines no test reached | `scripts/untested-lines.sh`, `api/coverage.runsettings` | |
| The C# build: warnings as errors, style, dead code | `api/Directory.Build.props`, `api/.editorconfig` | `docs/agents/clean-code.md` |
| The web's lint, dead code and layout | `web/eslint.config.mjs`, `web/knip.json`, `web/prettier.config.mjs` | |
| Dependency updates | `.github/dependabot.yml`; "Pins", below | |
| CodeQL's model packs, and whose approval merges | `.github/codeql/extensions/`, `.github/CODEOWNERS` | |

What ties them together:

- **CI and a contributor run the same commands.** `scripts/check.sh` holds each check's command, and the workflows call it by the check's name. Its header says which checks the workflows still run as steps of their own, and which run only on GitHub. It reads the `changed paths` patterns from the workflows, so a local run skips what CI would.
- **Every check reports on every PR** (ADR-0028). The check workflows have no `paths` filter. Each one's first job, `changed paths`, decides whether the rest have anything to do, and they skip themselves with `if`, which satisfies a required check; they run unless it says there's nothing to do, so a broken detector runs everything. `web.yml`'s job decides twice: a change under `api/` runs the e2e job, which runs the real API, but not the `storybook` job, whose stories only read the API's generated types under `web/`, and it sends Chromatic nothing, since every picture is of fixed data. Chromatic's checks report too: `chromatic-skip` tells both its projects to skip such a commit, and `ui-tests-dependabot` reports them on Dependabot's PRs, which get no Chromatic token (`web.yml` says why).
- **One GitHub Actions review, Claude's.** The `claude-review` label starts it. It reads `.github/review/brief.md` and `AGENTS.md` from `main`, and the PR's files, without its agent configuration, from `pr-head/`, and comments through its tools. It's advisory, and says on the PR when it fails. Codex's review isn't a workflow: the owner comments `@codex review`, which their ChatGPT plan covers, and it follows the same rules in `AGENTS.md`. A workflow would need OpenAI API credit instead (#599).
- **Actions are pinned by commit SHA,** with the version in a comment (`uses: actions/checkout@<sha> # v5.1.0`; ADR-0028), and Dependabot moves both.

**Merging to `main`** is set in GitHub, not in a file. Branch protection requires ten checks of everyone but admins: `format and analyzers (dotnet format)`, `integration tests (HTTP vs real Postgres)`, `OpenAPI client drift`, `image scan (Trivy)`, `lint (eslint)`, `production image build (next build)`, `e2e (Playwright, mocked + real API)`, `terraform fmt and validate`, `UI Tests: social-tennis` and `UI Tests: social-tennis_storybook`. A failed `storybook` job holds the merge as well, since it leaves both `UI Tests` checks unreported; reviews by Claude and Codex are advice, and never required (ADR-0028). A ruleset on the default branch adds the rest: changes arrive by pull request with a code owner's approval and are squash-merged; the branch can't be deleted or force-pushed; and a CodeQL alert at error level, or a security alert of high severity or above, blocks the merge. CodeQL runs as GitHub's default setup, with no workflow file, on Actions, C# and JavaScript/TypeScript, and reads the model packs on its own.

## Pins

Each version is pinned in the file that uses it: `web/package.json`, the `.csproj` files, the Dockerfiles, the compose files, `infra/versions.tf`, the sandbox kits (`.sbx/kits/`) and the scripts. A pin's reason is a comment beside it, except in `web/package.json`, whose reasons are listed below. Dependabot moves them monthly (#113), one grouped PR per ecosystem (`.github/dependabot.yml`). It can't see an image named in a script or in Terraform, a CLI extension, or anything in `.sbx/`. Each of those pins says so beside it, and is bumped by hand. Two images are pinned in more than one file, and the copies must agree (`scripts/check-pins.sh`, which `infra.yml` runs, names the files): Postgres and the Azure CLI. When Dependabot moves the copy it can see, its PR fails until the others are moved on the same branch.

**Bumping a digest-pinned image** (#25). Each `FROM` in the Dockerfiles, and each compose `image:`, is `tag@sha256:digest`: the tag says what it is, the digest fixes the exact image. Compose's SDK and Node images are the Dockerfiles' own, so tests run on what builds the release. Dependabot's `docker` and `docker-compose` updates each open a PR that moves both; CI builds and tests it like any change. By hand: `docker buildx imagetools inspect <image>:<tag>` prints the current digest (the `Digest:` line); put it after the tag, then run the API and E2E suites. Keep the tag, never a digest alone, so a reader and Dependabot both know what is pinned.

**Adding or bumping a NuGet package.** Each project's `packages.lock.json` fixes the version and hash of every package it restores, the ones it names and the ones those bring in. A container's restore and `api/Dockerfile`'s fail (`NU1004`) if it doesn't match the project file. After changing a project's packages, run `docker compose run --rm --no-deps api-tests dotnet restore --force-evaluate` and commit the lock files. Dependabot's PRs update them.

**`web/package.json`'s pins and overrides,** whose reasons JSON can't hold:

- `@playwright/test` equals the Playwright image's tag in `docker-compose.yml`, where the browsers are (`.github/dependabot.yml` says how the two move).
- `@dnd-kit/react` and `@dnd-kit/dom` are exact: before 1.0, a minor version may change the API.
- `esbuild` is exact: it bundles the mock API, and Storybook and Vite take the same copy.
- The other exact pins (Next.js, React and `eslint-config-next`, Storybook and Vite, msw and openapi-msw, chromatic and `@chromatic-com/playwright`, `@axe-core/playwright`, knip, pg and `@types/pg`) were added exact, with no reason recorded. Dependabot moves them as it does the rest.
- Prettier and its plugins: a new version can change the layout, so run `npm run format` on their Dependabot PR's branch: CI's lint job only checks the format.
- The `js-yaml` override clears a CVE in openapi-typescript's dev chain. `@typescript-eslint/typescript-estree`'s `minimatch` is overridden to 11 (no fixed 10.x, #133). Storybook's docgen plugin (`@joshwooding/vite-plugin-react-docgen-typescript`, held at 0.7.x by `@storybook/react-vite`) has its `glob` overridden to 14, which brings a fixed `minimatch` (Dependabot alerts 31 and 36; no fixed 13.x); the plugin only calls `globSync`, which 14 keeps. Each override goes once its parent ships a fixed version: for the docgen plugin, when Storybook takes its 0.9 line, which has no `glob`.

## Where this goes next

The work queue is [#128](https://github.com/l1em1on1/social-tennis/issues/128).
