# Architecture

> **Maintenance contract**: this document maps the system *as built*, and a change to its shape updates it in the same commit (`CLAUDE.md`, "Docs point to the source"). It names the file that holds a fact rather than copying it. If a diagram here disagrees with the code, the document is wrong: fix it with the change that made it wrong.

Technical documentation for the system as built. The **domain** lives in [CONTEXT.md](../CONTEXT.md), the **decisions and their rationale** in [docs/adr/](adr/), the **plan** in the [GitHub issues](https://github.com/l1em1on1/social-tennis/issues) (#1 is the spec; the rest are tracer-bullet tickets, grouped by milestone). This file documents the *mechanism*: what runs where, and how the pieces talk.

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

Signed-in pages are **server components** rendered per request (`export const dynamic = "force-dynamic"` on the `(app)` layout — no build-time snapshot). They call the API directly from the server with the generated typed client; no route-handler hop, per Next.js BFF guidance. `getViewer()` (`src/lib/viewer/`) resolves the User once per request (React `cache`), shared by the shell layout and the page.

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as web (Next.js server)
    participant A as api (ASP.NET Core)
    participant P as Postgres

    B->>W: GET /
    W->>A: GET http://api:8080/auth/me and /players (getViewer, shell layout)
    A-->>W: 200 { userId, email, admin, manages, managesClub, managesSocials } and { players: [{ id, name, clubs }], page }
    W->>A: GET http://api:8080/clubs (openapi-fetch, typed)
    A->>P: SELECT ... FROM "Clubs" (EF Core)
    P-->>A: rows
    A-->>W: 200 JSON { clubs: [{ id, name }], page: { total } }
    W-->>B: HTML (server-rendered)
    Note over B,A: The browser never talks to the api service
```

### Writes: one module sends, triages and lands them (#288, ADR-0042)

A form's write is a server action in `lib/actions.ts` (`"use server"`), and a plain form works without script. Every one that writes goes through `lib/writes/`, but for signing out, acting as another Player, and the notifications switch, which says itself whether it saved:

- **Sending.** `write(send, triage)` for a plain form, `writeForm` for a `useActionState` form, which must keep what was typed, and `writeCall` for a call a client component makes (a move on a Social's list, a swap in its draw), which hands a refusal's URL back rather than redirecting. `send` makes one call on the session's client, `apiWithSession()`, still the only seam; an action that makes two (a member's Level, then their Rating) makes two writes. `ids(formData, "leagueId", "teamId")` checks the ids first (ADR-0027). Values a form doesn't offer send nothing: `refuse(rule)` lands the refusal the API's would (`at(page).on(400, "name")`).
- **The triage, in a fixed order** (`writes/core.ts`, pure, no `@/` alias; `writes/index.ts` runs its steps):
  1. A 2xx refreshes (`revalidatePath`: the whole app, unless the action names a path, as the join link's `/manage/clubs/{clubId}`), then lands with its notice, on a bare path (which clears a notice from before), or where the API's answer says (a name as it holds it), or returns.
  2. A 401, the session gone since the page loaded, goes to sign in, as `getViewer` sends a page load (`signInPath`).
  3. `writeForm` only: a 400 with `errors` is the form's state, as is a refusal the action words there itself (`inForm`: a Social's form keeps what was typed on a 409), and nothing refreshes.
  4. A 409 whose `type` the action declares already so (`alreadySo`: a League started already) is a lost race, as in 6.
  5. The action's refusal rules, in order: the first that matches redirects, without a refresh, unless the action says a refusal refreshes too (`refreshRefused`: a Social's draw moved under the page).
  6. A 404, or a status the action tolerates as a lost race (a 403 for a League they don't run any more), refreshes, then lands without the notice, or returns.
  7. Any other 409 redirects to the page the write lands on with `page.conflict`; where only the API's answer says which page, it goes to the error page. A quiet write, which lands nowhere, refreshes and returns, whatever refusals it has words for.
  8. Anything else throws to the error page, naming the call: `DELETE /leagues/…/teams/… failed with 500`.
- **The URL.** A notice is one query parameter, `?notice=<slot>.<code>`. A refusal keeps the API's `type` as its code (ADR-0017); a bare status gets a web name (`conflict`). Query a page needs for itself, as the close screen's typed dates, or the name or Team a confirmation names (`/manage/clubs/{clubId}?name=…&notice=add.added`, `?team=…&notice=move.moved`), stays beside it.
- **The page side.** A page declares its slots' notices in a `notices.ts` beside it (`.tsx` where the words carry markup), words included (`notices("teams", { refused: { "on-the-ladder": … } })`), and the actions land on those declarations, so a code can't be sent that has no words. A slot is a place on the page: on the League's Manager page, `league` (its name, created, started), `stage`, `subs`, `move`, `teams`, `entry` (Join Requests, Players added or removed), `withdrawals` and `managers`; on a Social's page for its managers, `social` and `managers`; on its week's, `week`, `list`, and a slot for making its draw, taking it away and changing it (`draw`, `draw-removal`, `draw-change`), since a type means a different thing for each; on its members' week page, `reply`; on a Game's Match screen, `score` (marked not played too), `arrange` (its Date) and `sub`, whose words name the Stage where they need it. A form on two pages declares beside itself: a Social's score and added game (`score`, `game`) in `components/social-score-notices.tsx`, which its members' and managers' week pages read; the partner sheet's `partner` in `components/partner-messages.tsx`, whose `PartnerMessages` the League's page and the close screen render, and the tie form's `tie` in `components/tie-mark-notices.ts` (the form imports `markTie`, so it can't hold them), read by the ladder and a Game's Match screen. The page reads them with `read(await searchParams)`: the typed words, or nothing for a code it doesn't declare. A Club's page and its Members page, Profiles, the welcome card on Home and a join link's page, the Leagues page, the ladder, the League's Manager page (its refusals above the cards through `LeagueRefusal`), its Start screen, the close screen, Admin, a Game's Match screen and score form, a Player's availability and their usual week, and the Socials' pages read their actions' notices this way (a Club's through `ClubNotice` and `MembersNotice`, the League's page through `LeagueRefusal` and `PartnerMessages`, Admin through `AdminRefusal`, the Match screen through `GameNotice`, and the Socials' pages through `SocialNotice`, `WeekNotice`, `ReplyNotice` and `SocialScoreNotice`, which their stories render too). A page that sends someone back without a write, as the score form does when there's no Score for them to enter, lands on the same declarations with `refuse`. The one notice no page declares is the module's own, `page.conflict`, for a 409 nothing has words for: the app's layout shows it above any page (`components/shell/page-notice.tsx`).

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as web: unpairTeam (server action)
    participant M as lib/writes
    participant A as api
    B->>S: POST the form (no script needed)
    S->>M: write(send, { refused: teamNotices…on(409, "conflict") })
    M->>A: DELETE /leagues/{id}/teams/{id} (apiWithSession)
    A-->>M: 409 { type: "on-the-ladder" }
    M-->>B: redirect /manage/leagues/{id}?notice=teams.on-the-ladder
    B->>S: GET /manage/leagues/{id}?notice=teams.on-the-ladder
    Note over S: the page: teamNotices.read(query) → "They're on the ladder"
```

## Authentication

Passwordless magic-link login (ADR-0004), with the session held as an **opaque, revocable API credential** (ADR-0026); logout is a row update and takes effect immediately.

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
    A->>P: under the address's quota? store SHA-256(link token), email, expiry
    A->>M: IEmailSender sends the sign-in email<br/>(dev: written to the log)
    A-->>W: 202 (no user enumeration), or 503 if the email wasn't accepted
    M-->>B: email with the link (…&join=code when there is one)
    B->>W: GET /auth/verify?token=…
    W-->>B: page with a "Sign in" button (redeems nothing)
    B->>W: POST (server action) { token }
    W->>A: POST /auth/sessions { token }
    A->>P: token unused + unexpired? mark used, create the User if new, create session (hashed)
    A-->>W: 200 { session token, expiresAt }
    W-->>B: redirect to / (or /join/code) + HttpOnly session cookie (__Host-st_session over https)
    B->>W: any page
    W->>A: Authorization: Bearer session token
    Note over B,W: Browser holds only the HttpOnly cookie —<br/>never sees an API credential it can read
```

Mechanics worth knowing:

- **Tokens at rest are SHA-256 hashes** (`MagicLinkTokens`, `SessionTokens`); the raw values exist only in the emailed link and the cookie (ADR-0026).
- **Magic links are single-use and expiring** (config: `Auth:MagicLinkLifetimeMinutes`, default 15); sessions expire after `Auth:SessionLifetimeDays` (default 30) and die instantly on logout (`RevokedAt`). A link is claimed by one conditional update (`UsedAt IS NULL`), so two redemptions at the same moment make one session, and redeeming one link uses up the address's other unused links (#109). Redemptions for one address run one at a time, under the same per-address advisory lock as requests (`Features/Auth/AddressLock.cs`), so two of its links redeemed at once can't deadlock. A missing or null token is a 401.
- **A User is created when a link is redeemed, not when one is asked for** (#108). A link belongs to an email address (`MagicLinkTokens.Email`, no foreign key), and the first redemption for an address inserts its User (`UserAccounts.EnsureAsync`, which yields to a User a Manager already created by adding a Player for that email). So an address nobody answers for never appears in the Admin's Users list. Every redemption also sets `Users.LastSignedInAt`, which the retention job counts from (#117, ADR-0024); it is null for a User who hasn't signed in since it was added.
- **Two gates on the web side**: `src/proxy.ts` (Next 16's renamed middleware) redirects visitors with no session cookie to `/login` (except the auth pages, `/health` and the privacy notice, `/privacy`) — a presence check only; real validity is enforced per request by the API's `SessionToken` Bearer scheme, and a 401 sends the page, or a write, back to `/login`.
- **Redirect origins** come from `PUBLIC_BASE_URL` (compose env; ADR-0026).
- **Cookies are `Secure` exactly when `PUBLIC_BASE_URL` is https** (`secureCookies()` in `src/lib/session.ts`), not by `NODE_ENV` (ADR-0026). Over https the session cookie is named `__Host-st_session` (`sessionCookie()`, #53): the browser accepts it only Secure, on `Path=/` and without a `Domain` (ADR-0026). Over http it is `st_session`.
- **Security headers** (#53, ADR-0027). `src/proxy.ts` runs on every page request (all paths but `_next/static`, `_next/image` and the icon) and sets:
  - a **Content-Security-Policy** with a fresh nonce per request, as in Next's CSP guide: `default-src 'self'`, `script-src 'self' 'nonce-…' 'strict-dynamic'`, `style-src 'self' 'nonce-…'`, `img-src 'self' blob: data:`, `font-src`/`connect-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, plus `upgrade-insecure-requests` over https. The proxy puts the policy on the request too, which is how Next finds the nonce and adds it to its own scripts. That only happens while rendering, so the root layout calls `connection()` and every page renders per request. `next dev` adds `'unsafe-eval'` and inline styles, which React's dev tooling needs.
  - **`Strict-Transport-Security: max-age=31536000`** over https only (no `includeSubDomains`).

  `next.config.ts` adds the same static headers to every response: `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` (the verify page also sets `no-referrer`), `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, a `Permissions-Policy` that turns off camera, microphone, location, payment and USB, and no `X-Powered-By`. `e2e/security-headers.spec.ts` asserts the headers on `/login` and on a signed-in page, and that a page runs under the policy with no violations. `e2e/csp-injection.spec.ts` adds a script without the nonce to `/login`'s HTML in flight and checks it is blocked while the page's own scripts run. It turns off Chrome's local-network check for that file only (#135), and takes no Chromatic snapshot (#155); ADR-0027 says why.
- **Ids from forms are checked before they reach an API path** (ADR-0027): server actions and pages accept only a UUID (`isId()` in `src/lib/ids.ts`) for any id they put in a path. `/login?sent=` is shown back only if it looks like an email address.
- **OAuth-readiness** (ADR-0004): `ExternalLogins` (provider + subject, unique) hangs off `User`, empty in v1.
- **Deny by default** (ADR-0017): a fallback authorization policy requires a session on every API endpoint. Only `POST /auth/magic-link`, `POST /auth/sessions`, `/health`, `/health/ready` and the OpenAPI document opt out with `AllowAnonymous()`. `OpenApiContractTests` calls every published operation anonymously and fails if one outside its allow-list answers.
- **Abuse limits on requesting a link** (#108):
  - **Per client, 429.** One client may ask `Auth:MagicLinkRequestsPerClientPerMinute` (default 5) times a minute; then the route answers 429 and the login page says to wait a minute. The client is the browser's address. Every request reaches the API from the BFF, so the BFF reports it: the login action takes the **right-most** `X-Forwarded-For` entry (`src/lib/client-address.ts`; ADR-0026). It sends that as `X-Client-Address`, which the API reads (`Authentication/ClientAddress.cs`) and never `X-Forwarded-For`. An IPv6 client is keyed by its /64; a request with no usable address shares one `unknown` bucket. Limits are in memory, per replica (ADR-0026).
  - **Across all clients, 429.** `Auth:MagicLinkRequestsPerMinute` (default 60) is a ceiling behind the per-client limit, checked in the handler (`MagicLinkCeiling`), after the middleware (ADR-0026).
  - **Per address, 202 and no email.** An address holding `Auth:MaxLiveMagicLinksPerAddressAndClient` (default 5) unused, unexpired links from this client, or `Auth:MaxLiveMagicLinksPerAddress` (default 10) from every client together, gets the usual 202 but no new email (ADR-0026). A link stores a SHA-256 of its client's key (`ClientHash`), not the address. The count and the insert run under a per-address advisory lock, so concurrent requests can't each slip in under the quota. An expired link stops counting the moment it expires.
  - The compose stack raises the per-client limit to 1000, because the E2E suite signs in from one container (ADR-0026).
- **Delivery seam**: `RequestMagicLink` knows only `IMagicLinkSender`. Its one implementation writes the sign-in email with `EmailTemplate`, the one template every email uses (a heading, short paragraphs, one button with its address beneath it, and a footer linking the privacy notice; ADR-0040), and hands it to `IEmailSender` (`Email/`), the single seam for all email. The provider behind it is chosen by configuration alone: `Email:Provider` is `Log` by default (the email, link included, is written to the API log, with the address masked to its first character and domain, `a***@example.com`; ADR-0026) or `AzureCommunicationServices` (ADR-0020), which also needs `Email:FromAddress` and `Email:AzureCommunicationServices:ConnectionString`. A real provider with settings missing stops the API starting, and so does `Log` outside Development unless `Email:AllowLogProvider` is `true` (#107), which only the compose stack and Terraform's no-email path set. Tests substitute a capturing `IEmailSender` and read the link out of the email.
- **A failed send is a 503, and retryable**: providers throw `EmailDeliveryException` when the mail service refuses the email. The handler then deletes the link it had just stored and answers 503 (ADR-0026); the login page says nothing was sent and offers the form again. "Refuses" includes not being reachable: the Azure client is given one retry and a ten-second timeout. A send that ends any other way (the caller gone, a bug) removes the link too, and stays a 500, which the login page reports as a fault on our side, never as a bad address. The Azure provider returns once the service has accepted the email, not once it has been delivered, so a bounce is not seen here.
- **Opening the link redeems nothing** (ADR-0026): `/auth/verify` is a page with a "Sign in" button; the token is redeemed by that button's POST (a server action), which sets the cookie.

## Errors, health and time

- **Every error has a ProblemDetails body.** `AddProblemDetails` with `UseExceptionHandler` (outside Development, where the developer exception page already answers in the same format) covers unhandled exceptions; `UseStatusCodePages` fills in bodiless 4xx/5xx such as the authorization 401 and the rate limiter's 429.
- **Two health endpoints**, both anonymous. `GET /health` says the process is up and runs no checks, so it never touches the database: it is for a host's liveness probe (ADR-0019). `GET /health/ready` adds "migrated and can reach Postgres" (`AddDbContextCheck`); compose healthchecks and the E2E runner use that one.
- **Logs are JSON outside Development** (#115): one object per line from the built-in JSON console formatter, with scopes, so each line carries its `RequestPath` and `TraceId`. In Azure they land in Log Analytics (`ContainerAppConsoleLogs_CL`, the line in `Log_s`, 30-day retention), where the saved query "API errors" (`azurerm_log_analytics_saved_search.api_errors`) lists errors and crashes from the API and its jobs, with the request path and trace id read from the scopes when there are any. Rows without scopes (startup, jobs) and the runtime's plain-text "Unhandled exception" crash output are kept. Each request is one line from ASP.NET Core's HTTP logging: method, path, status and time. The query string is left out, since it can hold what someone typed in a search, and the health probes aren't logged. Two more saved queries read response times ("Slow requests") and EF Core's commands ("Database commands"). `LoggingTests` signs in, uses the session and signs out with every category at Trace, and fails if the link's token or the session token appears in any line; it also opens a Club's join link and asks through it, and fails if the join code does. The `Log` email provider writes the link on purpose and is never the production setting (#107).
- **One clock.** `TimeProvider` is registered once and injected into handlers and the session scheme; nothing calls `DateTimeOffset.UtcNow` (ADR-0016). Tests can replace it to stand either side of a deadline.

## Notifications

Feature code tells Users what happened through one seam, and knows nothing of channels, providers, switches or delivery (#22, ADR-0040). Everything is in `api/src/SocialTennis.Api/Notifications/`, registered by `AddNotifications`; #360 plans the channels and the queue service beyond it.

```mermaid
sequenceDiagram
    participant H as Handler (ArrangeGame)
    participant N as Notifier
    participant Q as INotificationQueue<br/>(InProcessNotificationQueue)
    participant D as NotificationDispatcher<br/>(own scope, background)
    participant P as Postgres
    participant M as INotificationComposer<br/>(GameDateAgreedComposer)
    participant C as INotificationChannel<br/>(EmailChannel)
    participant E as IEmailSender

    H->>P: save the action, commit
    H->>N: Raise(GameDateAgreed, audience: Players, raised by User)
    N->>Q: Enqueue (returns at once, never throws)
    H-->>H: 204 to the caller
    Q->>D: one at a time, after the request
    D->>D: Notifications:Enabled? (off: stop)
    D->>P: Players → their Users, each once, not the one who raised it, none switched off
    D->>M: ComposeAsync(notification), the composer for its type
    M->>P: the Game's details
    M-->>D: NotificationMessage: title, lines, link, calendar file
    D->>C: DeliverAsync(message, recipients), each channel in turn
    C->>E: EmailTemplate, one email per User, the file attached
    Note over D,C: a failure is logged; the other channels and Users still go
```

- **Raising.** A handler raises a typed record (`Notification`; the first is `GameDateAgreed`) with a `NotificationAudience`: the Players it concerns and the User who acted, after its transaction commits. `Notifier.Raise` hands it to the queue and returns; a queue that throws is logged, never the action's failure.
- **The queue.** `InProcessNotificationQueue` is a bounded `Channel<T>` (1000) read by a `BackgroundService`, which resolves `NotificationDispatcher` in a new scope per notification. A full queue drops and logs. On a graceful stop the service stops reading and finishes the one under way, then `StopAsync` delivers what is left, all within the host's shutdown timeout (at the timeout the one under way is cut off, and what's left is logged). Asked to stop twice, as the test host does, it stops once. A crash loses what's queued. A scheduled job starts no hosted service, so jobs raise nothing yet. #360's queue replaces the two registrations.
- **The dispatcher** is the one place that decides who hears and what they're told: the global switch `Notifications:Enabled` (on in `appsettings.json`; `Notifications__Enabled=false` turns everything off), then the audience's Players' Users, each once, without the one who raised it, a Former player's (no User), or a User with `Users.NotificationsOff`. Both switches are read at delivery, so they stop what is queued too. Then it composes the message once, with the composer registered for the notification's type (none: an error logged, nothing sent; `NotificationComposersTests` checks every kind has one), and hands it to each channel. Each channel's failure is logged and the rest go on.
- **Composers** (`INotificationComposer`, through `NotificationComposer<T>`) write what a kind says, the same on every channel: a `NotificationMessage` with a title, a few short lines of plain text, a `NotificationLink` into the web app as a path, and any files. No HTML, and no wording for one channel. A new kind is a record, its composer, and a line in `AddNotifications`.
- **The email channel** (`EmailChannel`) knows no kinds: it renders the message with `EmailTemplate` (the title as subject and heading, each line a paragraph, the link as the button, the files attached) and sends one email per User through `IEmailSender`, so the provider is the Email section's, as for sign-in links. Links go to the site of `Auth:VerifyUrlBase` (`/games/{id}`, `/profiles`, `/privacy`). An address the provider refuses is logged and the rest still go. `OutgoingEmail` carries attachments (`OutgoingAttachment`: name, media type, bytes): the Azure provider adds each as an `EmailAttachment`, and the `Log` provider names each with its type and size.
- **A Game's Date agreed** (#22 event 4). `PUT /games/{gameId}/date` raises `GameDateAgreed` when a Date is set or moved (a new Date or start time), for the Game's other Players by the lineup (Substitutes in their regular's place, #11), not the Player who set it. Clearing it, re-saving it or changing only the Court raises nothing. `GameDateAgreedComposer` titles it "Your game's on: Sat 12 Dec, 18:30", then says who set it, the Sides as the Match screen names them, "Sat 12 Dec, 18:30 · 6 - astro", and the League and Club, links "See the game", and attaches `game-YYYY-MM-DD.ics` (`text/calendar`). The file is `GameCalendarFile`, a port of the web's `lib/calendar.ts` with the route's summary and description, so a member who has both gets one event; `GameCalendarFileTests` holds whole files the web's function printed.
- **Each User's switch** is `GET`/`PUT /notifications/preference` (`Features/Notifications/`, any signed-in User, about themselves: `{ on }`), stored as `Users.NotificationsOff` (false by default, so everyone is on). Profiles shows it as the Notifications card (`components/notification-switch.tsx`): a `role="switch"` button that flips at once (`useOptimistic`), saves through `setNotifications` in a transition with a Spinner while it goes, and says "Got it!" or "That didn't save". Two taps send two saves, one after the other (Next.js dispatches Server Actions one at a time per client).

## Web app shell

The web UI is built on one foundation (ADR-0014), so a feature adds screens, not plumbing. Each part says what it is in its own file. What holds across them:

- **Tokens only.** Screens colour with the semantic tokens in `src/app/globals.css`, which clears Tailwind's default palette, so a raw colour utility doesn't exist. The fonts are set in `src/app/layout.tsx`, and the Hard court look is ADR-0014's amendment.
- **Owned primitives.** Screens build from `src/components/ui/`, and every interaction shows it's working: a form with a server action submits through `SubmitButton` (`SubmitIconButton` on a list row), a link shaped like a button is a `ButtonLink`, and the navigation uses `LinkPending`. Each shows a Spinner until the action, or the next page, is done. Tap targets are at least 44px (ADR-0014).
- **One shell.** The `(app)` route group's layout holds the header, the navigation (`components/shell/`) and the "Playing as" switcher. Content is a phone's width below `md` and up to `max-w-5xl` above it, where pages lay out in columns; forms and pages about one thing stay a centred column (`components/shell/page-column.tsx`). Each segment streams its `loading.tsx` and catches with its `error.tsx`. `app/error.tsx` catches what the shell layout itself throws, since a segment's boundary sits inside its layout, and `app/not-found.tsx` also answers pages a role refuses.
- **The Acting Player** is the `st_player` cookie, set only by `switchActingPlayer` (`lib/actions.ts`) to a Player the User holds, and read by `getViewer()` (`lib/viewer/`), which falls back to the first Player.

### Where each feature lives

A feature's routes, refusals and rules are in its handlers' and contracts' doc comments, its screens in their components, its words in `CONTEXT.md`, and its reasons in the ADRs. Signing in and notifications have sections of their own, above.

| Feature | API | Web | Reasons |
|---|---|---|---|
| Clubs: members, Level and Rating, joining, courts | `Features/Clubs/`, `Membership/` | `app/(app)/manage/clubs/`, `app/(app)/join/` | ADR-0007, ADR-0032, ADR-0038's amendment, ADR-0039 |
| Players and their default times | `Features/Players/` | `app/(app)/profiles/` | |
| Leagues: Teams, the start, the ladder and Standings, closing a Stage, moves, Withdrawal, the partner swap | `Features/Leagues/`; `Domain/Ladder.cs`, `Standings.cs`, `Relegation.cs` | `app/(app)/leagues/`, `app/(app)/manage/leagues/` | ADR-0013, ADR-0030, ADR-0031, ADR-0035, ADR-0036 |
| Games: Scores, who plays, Substitutes, arranging, corrections, settling | `Features/Games/`; `Domain/GameRules.cs`, `ScoreRules.cs`, `GameLineup.cs` | `app/(app)/games/` | ADR-0006, ADR-0008, ADR-0017, ADR-0018 |
| Home | `Features/Leagues/GetPlayerGames.cs`, and the Socials reads | `app/(app)/page.tsx` | |
| Socials: weeks, replies, the list, the draw, scores | `Features/Socials/`; `Domain/SocialWeeks.cs`, `SocialPlaces.cs`, `SocialDraw.cs`, `SocialRounds.cs` | `app/(app)/socials/`, `app/(app)/manage/socials/` | ADR-0038, ADR-0039 |
| Roles and Admin | `Access/`, `Features/Users/`, the role routes in `Features/Clubs/` | `app/(app)/admin/`, `app/(app)/manage/` | ADR-0022, ADR-0034 |

What ties them together:

- **Rights are the API's.** Each response says what the caller may do with what it returns (`canManage`, `runsClub`, `canScore`, a Game's operations), and the pages read that and never work out rights themselves. `Access/ManagerAccess.cs` decides them (ADR-0017, ADR-0034): the named policies on the routing tables ask it, and so do the handlers whose routes are for a League's Players as well as its managers.
- **Refusals reach the page in its URL** (ADR-0042; "Writes", above).
- **Where the web previews a rule, it keeps a copy of the API's, and each names the other:** a Score's rules (`lib/score.ts`, `Domain/ScoreRules.cs`), where each Team goes at a close (`relegate` in `lib/league.ts`, `Domain/Relegation.cs`), a week's places (`placesOf` in `lib/social.ts`, `Domain/SocialPlaces.cs`), a Game's calendar file (`lib/calendar.ts`, `Notifications/GameCalendarFile.cs`), the League setup form (`components/league-setup-form.tsx`, `CreateLeagueRequest.Validator`), and the close screen's checks on replacements (`components/stage-close-form.tsx`, `StageClose.CloseAsync`). Change one, change the other.
- **One ladder build.** `StageLadder.BuildAsync` builds the ladder for its page, the close screen, the close itself, the auto-roll job and Home, so they all rank alike, by the League's Standings mode. Its `awaiting` (Games nobody scored, ties that decide who moves, partners leaving at the close) is what holds a close up, and what the held-up banner, the To do card, the close screen and Home show.
- **Who played is kept with each Score** (`GamesPlayed`), so the ladder, Home and the Game show a Team as it was when the Game was played, after a Substitute or a partner swap.
- **Locks.** Every advisory lock is in `Data/AdvisoryLocks.cs`, and the class that takes one says what it protects. A League's results lock puts its Game writes, the close and a Manager's move in turn. Locks taken together go in one order, which `AdvisoryLocks.cs` gives, so none deadlocks against another.
- **One way to sort a list:** tap to pick and tap where it goes, or drag, with a save per change (`components/ui/drag-sort.tsx`, `pick-bar.tsx`). A League's start ladder and a Social week's list share it, and the draw swaps two names by the same tap to pick.

### One app for every environment, and the mock API (ADR-0033, ADR-0009)

The web app is the same code and the same image everywhere. It never asks which environment it is in, and what differs comes from its settings (`API_URL`, `PUBLIC_BASE_URL`, `PRIVACY_*`). An ESLint rule holds `src/` and `next.config.ts` to that: no `NODE_ENV` or `MOCK_API`, and no import of MSW or the mock. The one exception is `proxy.ts`, which allows `eval` in the Content-Security-Policy under `next dev` only.

The mock API is a server of its own, `web/mock-api/`, which answers reads from a fixed world, as the real API would for the User signed in, and changes nothing (#234). All API calls happen server-side in the BFF, so pointing `API_URL` at it is the whole switch.

```mermaid
flowchart LR
    PAGES["web: server components /<br/>route handlers / actions"] -->|"fetch API_URL"| WHICH{{"API_URL"}}
    WHICH -->|"http://api:8080<br/>(production, web, web-e2e)"| API["api"]
    WHICH -->|"http://mock-api:8080<br/>(web-mock; web alone in dev)"| SRV["mock-api<br/>server.ts: node:http + MSW getResponse"]
    SRV --> H["handlers.ts<br/>openapi-msw, typed by schema.d.ts"]
```

- **Served by MSW's `getResponse`** over Node's `http`, bundled into one file by esbuild (`mock-api/Dockerfile`, built from `web/` with an ignore file of its own). It publishes no port and is in neither the release nor the infrastructure. `web/.dockerignore` keeps it out of the web image's build, and CI's `build` job checks that image for it.
- **Typed handlers.** `createOpenApiHttp<paths>` rejects a path, body, or status the contract doesn't declare. The one untyped handler is `/health`, which isn't in the contract, so that web's own `/health` runs for real.
- **A gap fails loudly.** A read with no handler, or a handler that throws, is logged and its connection dropped, so the page's fetch fails rather than seeing an answer the API never gave. Every write but signing in and out answers 501 `fixed-data`.
- **It doesn't check who asks.** Who may see what is the API's rule, tested against it (ADR-0033): a read the API would refuse the caller gets the fixture's answer. Where the fixture's own state would make the API refuse, it refuses as the API does (`handlers.ts`). With no session, `/auth/me` and `/notifications/preference` are a 401: signing in is the mock's own job.
- **Sign-in links** go to its log (`[mock-api] Sign-in link: …`), as the real API's `Log` email provider writes them.
- **Mock auth** accepts any magic-link token and keeps it base64url-encoded in the session token. When the token is an email address, the session is that User's. `mock-api/fixture.ts` is the whole world: its header lists who can sign in and what each sees, and its day is fixed (`FIXTURE_TODAY`).
- **The privacy notice** (`src/app/privacy/page.tsx`, ADR-0024) takes its controller and contact address from `PRIVACY_CONTROLLER` and `PRIVACY_CONTACT_EMAIL` (`src/lib/privacy.ts`). Production's address is a repository variable that Terraform passes on (`privacy_contact_email`), and the plan fails without it.

## Contract pipeline

The API is the source of truth for the contract. Types flow one way, C# → TypeScript, and the generated client is **committed** so drift is detectable (the CI client-drift job).

```mermaid
flowchart LR
    CS["C# endpoints<br/>api/src/SocialTennis.Api"] --> DOC["OpenAPI document<br/>GET /openapi/v1.json<br/>(served unconditionally)"]
    DOC -->|"npm run api:generate<br/>(openapi-typescript, in-container)"| SCHEMA["web/src/lib/api/schema.d.ts<br/>(committed, reproducible)"]
    SCHEMA --> CLIENT["web/src/lib/api/client.ts<br/>createClient&lt;paths&gt; (openapi-fetch)"]
    CLIENT --> PAGES["server components / route handlers"]
    SCHEMA --> MOCKS["web/mock-api/handlers.ts<br/>openapi-msw (typed mock API)"]
    SCHEMA --> E2E["web/e2e/support/api.ts<br/>createClient&lt;paths&gt; (openapi-fetch)<br/>the e2e suite's and the guides' calls"]
    SCHEMA -.->|"regen + git diff --exit-code<br/>= drift check"| CI["CI: api.yml client-drift job"]
```

Regenerating with no API change produces no diff — verified property, and the basis of the drift check.

Statuses that come from middleware rather than a handler are put into the document by `OpenApi/AuthorizationResponseTransformer`: every operation without `AllowAnonymous()` metadata gets a 401 with a ProblemDetails body, every one whose route names a policy a 403, and every one whose manager policy can hide what it names a 404, read from the same metadata the authorization middleware uses, so the client's types can't disagree with the behaviour.

**A refusal's code is in the contract** (ADR-0017). Each is a value of one enum, `Domain/RefusalCode`, kebab-case on the wire, and a handler refuses with one through `Contracts/Refusals`. A route declares its 409 with `.ProducesRefusal()` (`OpenApi/ProducesRefusalExtensions`): its body is a `RefusalProblem`, whose `type` is the enum, so the client has every code as one union. The web's words tables are checked against it (ADR-0042). Given codes, `.ProducesRefusal(…)` also lists them in the response's description, which reaches the client as its doc comment (`Conflict: not-played, already-scored, stage-closed`). The seven writes to a League Game's result or arrangement do, and the Match read's `operations` carry the same codes as values.

## Repository layout

```
/
├── AGENTS.md                   the rules Codex, ChatGPT's code reviewer, reviews by
├── CONTEXT.md                  domain glossary (ubiquitous language)
├── docs/
│   ├── adr/                    architecture decision records; README.md lists them by area
│   ├── agents/                 agent workflow docs (ticket to PR, the local stack, issue tracker, triage, domain, endpoints, clean code)
│   ├── architecture.md         this file
│   ├── phase-1-score-collection.md  the plan for Phase 1, kept as a record
│   └── ui/                     how-to guides for members, League, Social and Club managers (#251), and the Phase 1 clickable wireframes; static files, published to GitHub Pages
├── docker-compose.yml          base stack: postgres + api + web (+ api-tests, e2e, storybook profiles)
├── docker-compose.dev.yml      dev overlay: bind mounts, dotnet watch, next dev
├── infra/                      Terraform for the PoC hosting (ADR-0019): toolbox image, root config, modules/
├── scripts/
│   ├── setup-hosting.sh        one-time hosting setup wizard (accounts, state storage, the two deploy identities; `identities` and `tighten` for a setup from before #111)
│   ├── setup-domain.sh         the club's domain, between deploys: Azure verifies the email DNS, the web certificate is bound
│   ├── restore-drill.sh        the restore drill (#52): the latest dump into a new, empty Neon branch, checked and timed
│   ├── e2e.sh                  builds the e2e stack's images, then runs Playwright
│   └── scan-image.sh           Trivy scan of a built image (CI's image scan)
├── sandbox.sh                  host entry point for the Docker Sandbox: sbx version, secrets, create, run
├── .sbx/                       Docker Sandbox (sbx) for agents — see .sbx/README.md
│   └── kits/                   v3 mixin kits attached at sandbox creation (<kit>.yaml, + <kit>.dockerfile)
│       ├── toolchain/          .NET 10 SDK + ICU, Node 24, csharp-ls, typescript-language-server, Chromium; the plugins
│       ├── context7/           Context7 MCP egress + proxy-injected API key; Context7 plugin
│       ├── github/             gh + git push over HTTPS, proxy-injected PAT, commit identity
│       ├── nuget/              nuget.org egress for dotnet restore / csharp-ls
│       └── rtk/                the RTK binary, and its Claude Code hook registered at creation
├── .claude/                    Claude Code project config: settings.json (plugins, hooks), skills/
│   └── hooks/                  lsp-restore.sh, sandbox-check.sh (SessionStart); worktree-create.sh, worktree-remove.sh (#185)
├── .vscode/extensions.json     extensions VS Code recommends for editing on the host (no C#: no SDK there)
├── .github/                    workflows/ (CI, deploys, Pages, review, uptime), dependabot.yml, CODEOWNERS, the PR template
│   └── codeql/extensions/      CodeQL model packs, which default setup reads: csharp-models/ (a barrier for the dev email log's masked address)
├── api/
│   ├── SocialTennis.slnx       .NET 10 solution (new XML format)
│   ├── Dockerfile              multi-stage: sdk:10.0 build → aspnet:10.0-noble-chiseled-extra runtime (non-root, no shell)
│   ├── dotnet-tools.json       local tool manifest (dotnet-ef)
│   ├── */*/packages.lock.json  each project's NuGet packages, locked
│   ├── src/SocialTennis.Api/
│   │   ├── Program.cs          minimal API: DI, deny-by-default auth, migrate-on-start, feature registration, OpenAPI, /health
│   │   ├── Domain/             entities (Club, User, ExternalLogin, tokens, ...)
│   │   ├── Data/               TennisDbContext, the advisory locks
│   │   ├── Features/           vertical slices: handler per endpoint + routing table (ADR-0010)
│   │   │   ├── Auth/           magic-link request/redeem, per-address lock, current user, logout
│   │   │   │   └── Contracts/  one file per request/response record
│   │   │   ├── Clubs/          Clubs, their managers, membership, invites, Players a Manager adds, their courts (#352)
│   │   │   ├── Players/        the caller's own Players; Rating; leaving a Club
│   │   │   ├── Users/          Users and the Admin role
│   │   │   ├── Leagues/        League setup, Join Requests, participants, a Player's Leagues, starting, the ladder
│   │   │   ├── Socials/        Social series and their weeks, replies, each week's list and its guests (#15)
│   │   │   ├── Games/          a League Game, entering its Score (#38), arranging it (#9) and its Substitutes (#11)
│   │   │   └── Notifications/  the signed-in User's own notification switch (#22)
│   │   │       └── Contracts/  one file per request/response record (each feature has one)
│   │   ├── Contracts/          cross-feature contracts — PageInfo (ADR-0012), SetScore (a Score's Set on the Match screen and the ladder), Refusals (ADR-0017)
│   │   ├── Validation/         FluentValidation filter + ValidatesBody<,>() (ADR-0011); a list's page and search checks
│   │   ├── Authentication/     session Bearer scheme, magic-link sender, options, token hashing, email rules, User rows, client address, request ceiling
│   │   ├── Membership/         ClubAdmission: who is in a Club without asking, and its per-email lock
│   │   ├── Roles/              AdminRoleRules: when Admin may be removed, and the role-change lock
│   │   ├── Accounts/           AccountDeletion: deleting a User, for the Admin endpoint and the retention job (#116, #117)
│   │   ├── Email/              IEmailSender seam (attachments too), the one EmailTemplate, its providers (log, Azure Communication Services), options
│   │   ├── Notifications/      Notifier for features, the queue and its background service, the dispatcher, a composer per kind, channels (email), GameDateAgreed with its composer and calendar file (ADR-0040)
│   │   ├── Access/             ManagerAccess, the rule for what a manager may do, and the policies that ask it; a refusal as 403 or 404 (#110); who runs a League (#220)
│   │   ├── OpenApi/            document transformers (401 on non-anonymous operations, 403 and 404 on those with a policy); ProducesRefusal, for a route's 409
│   │   ├── Json/               KebabCaseEnumConverter
│   │   └── Migrations/         EF Core migrations: one InitialCreate (ADR-0041), then one per model change
│   └── tests/
│       ├── SocialTennis.Api.IntegrationTests/   HTTP + real Postgres
│       └── SocialTennis.Api.UnitTests/          pure logic only, no DbContext
└── web/
    ├── Dockerfile              multi-stage: node:24-alpine build → standalone runtime as `node`; no build arguments
    ├── next.config.ts          output: "standalone"; static security headers
    ├── prettier.config.mjs, .prettierignore   the web code's formatter (ADR-0037)
    ├── playwright.config.ts    E2E projects: mock (web-mock, the screens' snapshots) and real (web-e2e, everything else)
    ├── playwright.storybook.config.ts, storybook-tests/   Storybook's accessibility check (#232), and drags on a story
    ├── playwright.guide.config.ts, e2e/guide/   takes the how-to guides' screenshots, by hand (#251, docs/ui/README.md)
    ├── .storybook/             Storybook (#46): main.ts, preview.tsx (globals.css, Figtree, Geist Mono, Big Shoulders), modes.ts (light at 360px, desktop at 1280px)
    ├── mock-api/               the mock API (ADR-0033): server.ts, handlers.ts (openapi-msw, reads only), fixture.ts (its fixed world, #234), its own Dockerfile
    ├── e2e/                    Playwright specs; support/ (login, axe, stack readiness, Chromatic's test, which waits for streamed content and puts the nav in flow, the typed API client, and Leagues in a known state)
    └── src/
        ├── proxy.ts            route gate + CSP nonce and HSTS (Next 16 middleware successor)
        ├── app/
        │   ├── (app)/          signed-in shell: /, /leagues, /socials (+ /socials/[socialId], its /past-weeks and /weeks/[date]), /profiles, /join/[code] (a Club's join link), /manage (+ /manage/clubs/[clubId] and its /members, /manage/leagues/new, /manage/leagues/[leagueId], /manage/socials/new, /manage/socials/[socialId], its /edit, /weeks/[date] and its /edit), /admin; a page's notices.ts beside it: what writes send it back with, words included (#288), or beside the form in components/ for one on two pages (the partner sheet's, the tie form's)
        │   ├── login/          magic-link request
        │   ├── auth/verify/    magic-link landing page; its "Sign in" button redeems the token
        │   └── health/         route handler: 200 when web reaches the API (the deploy check)
        ├── components/
        │   ├── ui/             owned primitives (ADR-0014), each with a *.stories.tsx
        │   ├── shell/          bottom nav, Player switcher, and the notice any page can have, with stories
        │   └── league-setup-form.tsx   the one client-state form: fields that depend on each other
        └── lib/
            ├── api/            generated schema.d.ts, client.ts, server.ts (session-aware); __mocks__/: Storybook's server.ts and the scripted client (#288)
            ├── viewer/         getViewer(): User, roles, Players, acting Player
            ├── writes/         every write through the BFF (#288, ADR-0042): core.ts (notices, the triage; pure), index.ts (write, writeForm, writeCall, refuse, ids)
            ├── actions.ts      server actions: every form's write, through writes/
            ├── league.ts       League wording: Types, Score format and Stage length in words, a date with its year (formatDate)
            ├── dates.ts        a calendar date from the API, read and said in UTC so no zone moves it (ADR-0016): asDate, sayDate
            ├── social.ts       Social wording: formats, singles, who it's for, a week's status, refusals, a member's place; placesOf, placeOf (#15)
            ├── member-socials.ts  the Socials tab's and Home's reads: each Club's Socials with their next weeks (#15)
            ├── join.ts         a Club join link's code: its shape, and its page's path
            ├── sign-in.ts      where a request whose session has gone signs in again
            ├── club.ts         a Club's pages on Manage: their paths, the Members page's view in its URL
            └── session.ts      cookie names, public-origin + Secure-cookie helpers
```

## Runtime configurations

One compose file is the truth for topology; overlays change *how* services run, never *what* they are (ADR-0005 as amended: nothing on the host but Docker).

| | Base (`docker compose up`) | Dev overlay (`-f docker-compose.dev.yml`) | Docker Sandbox (`./sandbox.sh`) |
|---|---|---|---|
| api | Built image (publish, chiseled `aspnet:10.0`) | `sdk:10.0` + bind mount + `dotnet watch` | Language servers from the sbx `toolchain` kit; stack still via compose, on the sandbox's own Docker daemon |
| web | Built image (standalone `server.js`) | `node:24-alpine` + bind mount + `next dev` | 〃 |
| postgres | `postgres:18-alpine`, `pgdata` volume | same | same |
| Use for | Prod-like verification | Day-to-day development (edit on the host, reload on save) | Agents; deny-by-default egress |

**Mocked API.** In the dev overlay `API_URL` can be set from the environment, so `API_URL=http://mock-api:8080` with `up --no-deps web mock-api` runs web alone against the mock API, to look at: no `api` or `postgres`, and nothing saves (#234). The `e2e` profile's `web-mock` is the same image as `web-e2e` and `web`, with its `API_URL` set to the mock.

**Healthchecks.** `postgres`, `api` and every web service declare one, and each `depends_on` waits for `service_healthy`, so `docker compose up` brings the stack up in order and `docker compose ps` shows what isn't ready. The `api` image is chiseled, with no shell, curl or wget (#25), so its probe is the app itself: `dotnet SocialTennis.Api.dll healthcheck` requests `/health/ready` and exits 0 or 1 without building a host. Under the dev overlay, which runs the SDK image, the probe calls `/health/ready` over bash's `/dev/tcp` instead. The web probe requests `/login` on loopback; the image sets `HOSTNAME=0.0.0.0` so the standalone server listens on all interfaces rather than only the container's own name. `start_period` is 180s to cover the dev overlay's first restore and compile.

Named volumes: `pgdata` (database, survives restarts; `down -v` resets), `nuget` (package cache), `web_node_modules` (keeps `node_modules` off the Windows bind mount), `e2e_node_modules` (the Playwright runner's own install: Ubuntu/glibc, where `web_node_modules` holds Alpine/musl binaries), `storybook_node_modules` and `chromatic_node_modules` (the same, one each, so no service's `npm ci` replaces another's install mid-run).

### Docker Sandbox

Where agents run: Claude Code inside a [Docker Sandbox](https://docs.docker.com/ai/sandboxes/) (`sbx`), put together as ADR-0025 records. It meets ADR-0005's rule (nothing on the host but Docker and `sbx`). Network egress is **deny-by-default**, and **credentials never enter the container**. The workspace is bind-mounted, so the sandbox edits the real repo. [`.sbx/README.md`](../.sbx/README.md) is the canonical reference for commands and setup. This section covers the mechanism.

`sandbox.sh` (run on the host; `--help` lists its options) is idempotent. Each step runs only when its output is missing:

0. **sbx version**: the kits are v3, which needs sbx 0.51 or later. An older sbx stops the script; a version it can't read only warns.

1. **Secrets**: prompts with hidden input for any of `github` and `context7` that is missing from sbx's global secret store, and pipes each value in on stdin. `--set-secret <service>` replaces one secret.
2. **Sandbox**: `sbx create ... claude .` with all five kits, if no sandbox named `social-tennis` (or `--name`) exists. sbx builds the local kits' images itself, with the host's Buildx, so there is no template step. That needs a builder that exports OCI images, which the default `docker` driver can't with Docker's classic image store, so the script first creates a `docker-container` builder (`sbx-kit-builder`, once) and selects it with `BUILDX_BUILDER`, unless `BUILDX_BUILDER` or `SBX_KIT_BUILDER` is already set. Kits attach only at creation, so changing one needs `sbx rm` followed by a re-run; `--name` creates a second sandbox beside a working one. It refuses to create one from a checkout whose kits aren't `origin/main`'s, unless `--any-kits` is given. Without that flag, it records the kits' git tree in the sandbox's `~/.claude/sandbox-kits`. A `SessionStart` hook (`.claude/hooks/sandbox-check.sh`) warns the owner and the agent when `main`'s kits have moved on from that, or when a plugin `.claude/settings.json` enables isn't installed.
3. **Remote Control setting**: `sbx settings set claude.remoteControl true` if it is not already on. This is a host-wide sbx setting, not a kit (ADR-0025): sbx keeps Remote Control's credentials on the host, and its proxy supplies them to sandboxes only while the setting is on. A failure only warns. `--no-remote-control` skips this step, the server and the flag in step 5.
4. **Detached, with a Remote Control server** (#179): `sbx run -d` starts the sandbox detached, so it keeps running with no session open (closing the terminal or logging out doesn't stop it). `claude update` runs in it (a failure only warns). Unless one is running, `sbx exec` starts `claude remote-control`, Claude Code's server mode, in a tmux session, `remote-control`. claude.ai/code and the app start sessions in the repo through it on demand. Started through `exec`, the server and its sessions have the sandbox's whole environment (the commit identity, the sentinels; ADR-0025). A loop restarts it every 30 s, for instance until `/login`. The server's first start in a new sandbox asks "Enable Remote Control? (y/n)", and it is not listed until that is answered. So for the first 2 minutes of each start, a watcher in the loop types `y` and then Enter when the pane's last line is exactly that question. Claude Code keeps the answer in the sandbox's `~/.claude.json`, so it is asked again only after `sbx rm`. After a sandbox stop, the next run of the script starts it again. `--install-service` (#180, Linux with systemd) does that at boot. It writes a systemd user unit, `sbx-<name>.service`, which is a oneshot running the script with `--no-attach`, plus `--no-remote-control` and `--debug` when given. With `RemainAfterExit=yes`, the sbx daemon it starts stays in the unit's cgroup. The unit sets `KillMode=process` (ADR-0025): a stop runs `ExecStop` (`sbx stop <name>`) and kills at most the script, if it is still running, so the daemon and every other sandbox keep running. It also turns on lingering, so the unit runs with no login.
5. **Attach** (unless `--no-attach`): `exec sbx run -- --remote-control`, so the session is reachable from claude.ai/code and the Claude mobile app as soon as it starts. It needs a claude.ai `/login` inside the sandbox, and no egress beyond `api.anthropic.com`.

The sandbox is sbx's built-in **`claude` agent**, a published v3 kit (`docker.io/sbx/claude`: Debian 13, Claude Code, git, gh, Docker), plus five **v3 mixin kits** (#175). Why v3: ADR-0005's amendment of 2026-11-17. Each kit is a descriptor (`<kit>.yaml`, Docker's [sandbox kit spec](https://github.com/docker/sandbox-kit-spec)) of capabilities: `network-policy@1` for egress, `credential@1` for a proxy-held secret, `lifecycle@1` for install hooks, `agent-context@1`/`@2` for instructions. Two kits also have image content (`<kit>.dockerfile`, multi-stage, ending `FROM scratch`), which sbx builds and layers over the agent's image. The wiring lives in the repo, and the only per-machine step is storing the secret values. sbx writes the kits' instructions into a section it manages in the sandbox's `~/.claude/CLAUDE.md`, outside the workspace, so the tracked `CLAUDE.md` is never modified. `docker buildx build -f .sbx/kits/<kit>/<kit>.yaml .sbx/kits/<kit>` checks a descriptor strictly with only Docker.

- **`toolchain` kit** carries what the claude kit lacks: the .NET 10 SDK copied from the `dotnet/sdk` image (ICU from that image too, since the claude kit has none), Node 24 and `typescript-language-server` with TypeScript pinned to 5.x (ADR-0025), and `csharp-ls`, each linked into `/usr/local/bin`. Nothing relies on an `ENV` in the kit's image (ADR-0025): `/usr/local/bin` is on the claude kit's `PATH`, which the LSP plugins inherit from Claude Code, and .NET tools find the runtime through `/etc/dotnet/install_location`. An install hook adds the plugins `.claude/settings.json` enables (`csharp-lsp`, `typescript-lsp`, `frontend-design`, `code-review`, `code-simplifier`, `feature-dev`, `playwright`, `security-guidance`; the `context7` kit adds its own), because enabling a plugin in project settings installs nothing. `github.com` is allowed while hooks run (the marketplace is a git repository). A second hook, as root, installs Debian's `chromium` and `python3-venv` (`deb.debian.org` and `dhi.io`, the image's apt sources, are allowed while it runs). The `playwright` plugin starts `npx @playwright/mcp@latest` with arguments it fixes, so four args with `env:` set `PLAYWRIGHT_MCP_BROWSER=chromium`, `PLAYWRIGHT_MCP_EXECUTABLE_PATH=/usr/bin/chromium`, and headless and in-memory profiles (ADR-0025). Its snapshots go to `.playwright-mcp/` (gitignored). At runtime the kit allows `registry.npmjs.org` (that server, fetched on each start) and `pypi.org` with `files.pythonhosted.org` (`security-guidance` installs the Agent SDK into `~/.claude/security/agent-sdk-venv` on its first session, a venv Debian's Python builds only with `python3-venv`). The e2e suite still runs in compose, on the Playwright image. The servers start in the session's folder: from the main checkout they read its code, not a worktree's, and entering a worktree mid-session (Claude Code's `EnterWorktree`) starts a pair there (checked 2026-12-01).
- **Hook order.** Install hooks run a provider's before its requirers', so every kit whose hook changes Claude Code's configuration (`toolchain`, `context7`, `rtk`) declares `requires: [claude]` (ADR-0025).

```mermaid
flowchart LR
    subgraph host ["Host"]
        S["sandbox.sh"] -->|"stdin"| SS[("sbx secret store<br/>github · context7")]
    end
    subgraph sbx ["Docker Sandbox: social-tennis (claude kit + 5 mixin kits)"]
        C["Claude Code<br/>GH_TOKEN=sentinel<br/>CONTEXT7_API_KEY=sentinel"]
    end
    PX["sbx egress proxy<br/>deny-by-default allow-list"]
    C -->|"gh / git over HTTPS"| PX
    C -->|"MCP"| PX
    C -->|"dotnet restore"| PX
    C -->|"Playwright MCP · Agent SDK"| PX
    SS -.->|"real value, injected<br/>into Authorization"| PX
    PX -->|"github.com · api.github.com"| GH[GitHub]
    PX -->|"mcp.context7.com"| C7[Context7]
    PX -->|"api.nuget.org"| NG[NuGet]
    PX -->|"registry.npmjs.org · pypi.org<br/>files.pythonhosted.org"| PK[npm · PyPI]
```

- **`github` kit** declares sbx's built-in `github` service as a `credential@1`, with a PAT of `l1em1on1-claude`, a dedicated account with write access to this repo only. The proxy sets `Authorization: Bearer <token>` on `github.com` and `api.github.com` (ADR-0025). The credential names `GH_TOKEN`, so it holds a sentinel, which `gh` needs to run. Four args with `env:` set `GIT_AUTHOR_*`/`GIT_COMMITTER_*` so sandbox commits are that account's (ADR-0025). SSH (`github.com:22`) is blocked, so the kit adds a global `url.https://github.com/.insteadOf git@github.com:` rewrite to the agent's own git config. The bind-mounted `.git/config` stays on SSH for the host.
- **`nuget` kit** only allows egress to `api.nuget.org`; it has no credential. `csharp-ls` needs a restore done *in the sandbox* (ADR-0025).
- **Language-server restores** (#121). A `SessionStart` hook (`.claude/hooks/lsp-restore.sh`) restores what the language servers read when it is missing or stale, or when a package `obj/project.nuget.cache` lists is gone from `~/.nuget/packages` (a new sandbox keeps the bind mount's `obj/` but not the package cache): `dotnet restore` synchronously (seconds; Claude's first reply waits for it), `npm ci --ignore-scripts --no-bin-links` in `web/` asynchronously (minutes on the bind mount; `--no-bin-links`: ADR-0025). Compose's .NET services set `SOCIAL_TENNIS_CONTAINER_BUILD=true`, which `api/Directory.Build.props` maps to `obj/container/` and `bin/container/`, so Docker builds and tests never overwrite the language server's `obj/`. These restores feed the language servers only; builds and tests stay in compose. One run after a project's packages change updates its `packages.lock.json` too, to commit with them. Worktrees (#185) go in the main checkout's `.claude/worktrees/` (gitignored), also when made from a session in a worktree: a `WorktreeCreate` hook (`worktree-create.sh`) replaces Claude Code's own creation with the same thing (a branch from `origin/main`, the `worktree-<name>` branch an earlier one left, or a pull request's head for `claude --worktree "#<n>"`, which arrives as `pr-<n>`, fast-forwarding a branch kept from an earlier one; a worktree that already exists is reopened as it is), writes a unique `COMPOSE_PROJECT_NAME` (`social-tennis-wt-<name>-<checksum of the name>`) to the worktree's `.env` unless it has one so its containers and volumes are its own, restores the new checkout's dotnet packages before returning its path (as the main checkout's `SessionStart` hook does) and its npm packages in the background, so LSP works there. The worktree hooks read their JSON with bash, not `jq` (ADR-0025); `lsp-restore.sh` takes the checkout as an optional second argument, resolved to an absolute path, and locks per checkout. `worktree-remove.sh` stops that compose project with the dev overlay too (`down -v`, only when the `.env` names it) and removes the worktree, keeping the branch; it exits non-zero while the directory is still there, so Claude Code reports the worktree as kept. Claude Code doesn't run it for a subagent's or workflow agent's worktree, which stays until it is removed by hand (CLAUDE.md).
- **`context7` kit** declares a custom `context7` service. The proxy rewrites the plugin's `Authorization` header to `Bearer <key>` for `mcp.context7.com`. sbx keeps its own copy of the key (ADR-0025). Its install hook adds the Context7 plugin.
- **`rtk` kit** has no egress or credential. Its image content is the RTK binary in `/usr/local/bin`, and its install hook runs `rtk init -g --auto-patch` as the agent, registering RTK's PreToolUse hook in `~/.claude/settings.json` after the claude kit has written that file. A second hook writes `~/.config/rtk/config.toml` with `exclude_commands = ["git commit", "git push"]`: `security-guidance` reviews a commit only when the command matches `Bash(git*commit*)` or `Bash(git*push*)`, which `rtk git commit` doesn't (ADR-0025).

## Deployment (PoC)

The PoC is hosted on Azure Container Apps with Neon for Postgres, both scaled to zero when idle (ADR-0019). The topology is the compose one with the database moved out: `web` is public, `api` has internal ingress only, and nothing else is exposed.

```mermaid
flowchart LR
    B[Browser]
    subgraph aca ["Azure Container Apps environment (UK South)"]
        W["web<br/>public ingress, https<br/>0–1 replicas"]
        A["api<br/>internal ingress only<br/>0–1 replicas"]
        J["job-purge-tokens, job-auto-roll, job-purge-inactive-accounts<br/>api image, cron 03:00, 00:15 and 03:30 UTC<br/>run and exit"]
        K["job-backup-database<br/>pg_dump, then az upload<br/>cron 02:30 UTC and before each deploy"]
    end
    S[("Backup storage<br/>Entra ID only, dumps kept 14 days")]
    N[("Neon Postgres<br/>free plan, suspends when idle")]
    G[["GHCR<br/>web and api images"]]
    L[["Log Analytics"]]
    M[["Azure Communication Services<br/>Email, sending as the club's domain"]]
    C[["Cloudflare DNS (DNS only, not proxied)<br/>app address; SPF, DKIM, DMARC"]]

    B -->|"https://&lt;app_domain&gt;<br/>Azure-managed certificate"| W
    B -.->|"resolves the address"| C
    W -->|"https://api.internal.&lt;env domain&gt;<br/>https only"| A
    A -->|"TLS, direct endpoint"| N
    J -->|"TLS, direct endpoint"| N
    K -->|"pg_dump, TLS verify-full"| N
    K -->|"managed identity"| S
    G -.->|"image pull"| W & A & J
    W & A & J -.->|"logs"| L
    A -->|"sign-in and notification emails"| M
    M -.->|"verified against"| C
```

- **Scale to zero.** After about five idle minutes both apps stop and Neon suspends its compute. The next request starts `web`, then `api` (which checks migrations), then the database. The first page load after idle has not been measured yet (#26).
- **web to api over https** (#111). `API_URL` is the api app's internal address (`ingress[0].fqdn`, `api.internal.<environment domain>`) with `https://`, and the api ingress sets `allow_insecure_connections = false`, so a plain-http request is redirected rather than served. The short name `http://api` that Container Apps also resolves is plain http, so web doesn't use it (ADR-0019, amendment of 2026-11-20).
- **Probes.** Azure probes the API on `/health`, which runs no checks, so probing never wakes the database. The startup probe allows two minutes for a cold start. `web` is probed on `/login`, which calls nothing. Web's own `/health` (`src/app/health/route.ts`) asks the API's `/health` and answers 200 or 503; anonymous visitors may open it. The deploy check uses it, not the probe, since it wakes the API.
- **Workload profile** (#150). The environment declares Azure's `Consumption` profile, and both apps and both jobs name it (`workload_profile_name`). Azure adds both whether or not Terraform declares them (ADR-0019, amendment of 2026-11-20).
- **Single replica.** Each app runs at most one replica (ADR-0019, amendment of 2026-11-20). `always_on = true` raises the minimum from 0 to 1. `long_cooldown = true` keeps an idle app for 30 minutes before it scales to zero, not Azure's default 5. Both are inputs of the deploy workflow, off by default, and hold only until the next deploy.
- **Database connection.** The API uses Neon's direct endpoint, not its pooler (ADR-0019). The migration lock is taken on the app's own database (`Database__MigrationLockDatabase`).
- **Addresses** (ADR-0021). The app is served at `https://<app_domain>`: a custom domain on `web` with an Azure-managed certificate, reached through a DNS-only A record (to the environment's static address) and an `asuid` ownership TXT record in Cloudflare. `PUBLIC_BASE_URL` and `Auth__VerifyUrlBase` are derived in Terraform: from `app_domain` once `app_domain_ready` is true, and from the environment's own domain before that or when `app_domain` is empty. Either way the address is https, so session cookies are `Secure`. The address Azure assigns keeps answering (Terraform output `default_url`). Getting there takes the same two deploys as email, with `scripts/setup-domain.sh` binding the certificate in between (ADR-0021).
- **Email** (ADR-0020). Sign-in emails go out through Azure Communication Services from `DoNotReply@<email_domain>`. The domain's DNS is in Cloudflare, where Terraform creates the ownership, SPF, DKIM and DMARC records. It takes two deploys (ADR-0020): the first (with `email_domain` set) creates the mail resources and DNS records; `scripts/setup-domain.sh` then has Azure verify them and sets `email_domain_verified`; the second links the domain and gives the API its `Email__*` settings, the connection string as a Container Apps secret. Until that second deploy, and whenever `email_domain` is empty, the API logs sign-in links instead (README, "Hosting"). Mail to the privacy notice's address is forwarded by Cloudflare Email Routing, set up by hand; Terraform's SPF record covers both senders.
- **Scheduled jobs** (#112, ADR-0019). Work on a timer is a Container Apps Job per job (`azurerm_container_app_job.scheduled` in `modules/compute`, cron in UTC). It starts the API image with `job <name>` (`dotnet SocialTennis.Api.dll job <name>`), which builds the API's services, runs that one job (`api/src/SocialTennis.Api/Jobs/`), and exits: 0 when it finished, 1 when it threw, 2 for an unknown name. It neither serves requests nor applies migrations, so a job that runs before the first start of a new API version can fail, and is retried once, then runs again the next day. Jobs are idempotent and read time from the injected clock (ADR-0016). There are three. `purge-tokens`, daily at 03:00 UTC, deletes used or expired sign-in links and expired or revoked sessions. `auto-roll` (#10), daily at 00:15 UTC (past midnight in London all year), closes every auto-rolling League's Stage that is past its deadline with nothing waiting on the Manager: its Standings decide the moves, and the next Stage opens on its default dates with no Team added. A Stage with a Game nobody scored, or a tie that decides who moves, stays held up for the Manager, and the tie check is made again under the close's locks. It closes through the same `StageClose.CloseAsync` as the Manager's close. `purge-inactive-accounts` (#117, ADR-0024), daily at 03:30 UTC, deletes the accounts whose last sign-in (`Users.LastSignedInAt`) is over 24 months ago, through `AccountDeletion`, as an Admin's delete does. It keeps anyone who has never signed in, and an Admin the deletion refuses; it checks the last sign-in again under the email's sign-in lock, so someone signing in as it runs stays. Then it forgets the names of guests on Social weeks dated over 24 months ago (`SocialReplies.GuestName` set to null, and `SocialRoundPlaces.GuestName` where a round with a score kept them, #16; the list and the draw say "Guest"), in the same job, so no other schedule is deployed (#15). Locally: `docker compose run --rm api job <name>`.
- **Backups** (#137, `modules/backup`; ADR-0019, amendment of 2026-11-20). Neon's free plan keeps 6 hours of point-in-time history. A second copy, kept longer and outside Neon:
  - **The job.** `job-backup-database` runs at 02:30 UTC, before the token purge. An init container (`postgres:18-alpine`) runs `pg_dump --format=custom --no-owner --no-privileges` into an EmptyDir volume, over the direct endpoint with `sslmode=verify-full` against the image's CA bundle (`modules/database` output `libpq_uri`). Then the Azure CLI image signs in as the job's user-assigned identity and uploads the file to `backups/dumps/<UTC time>.dump`. No image is built for it: both are public and pinned by digest.
  - **The storage.** Its own account: Entra ID only (no shared key, no SAS, nothing public), TLS 1.2, infrastructure encryption. A lifecycle rule deletes dumps after 14 days, and blob soft delete keeps a deleted one for 7 more. Terraform manages the account through Azure Resource Manager only (`features.storage.data_plane_available = false` in `versions.tf`), so the Contributor deploy identity needs no data-plane role.
  - **The one owner step.** The deploy identity can't grant roles, so the owner gives the job's identity Storage Blob Data Contributor on the container, once, after the deploy that creates it (README, "Backups").
  - **Before each deploy.** The apply job signs in with `azure/login` and starts the job through Azure Resource Manager (`az rest`), waiting up to 15 minutes. A failed backup stops the deploy. `skip_backup` skips it, and on the first deploy, before the job exists, the step says so and goes on.
  - **Restoring:** `docs/runbooks/restore-database.md`, which #52's drill follows.
- **Cost guard.** A budget on the resource group emails when actual or forecast spend reaches the configured amount.

### Terraform (`infra/`)

| Piece | Where | Note |
|---|---|---|
| Toolbox image | `infra/Dockerfile`, `infra/compose.yml` | Terraform + Azure CLI in one image, so neither is installed on the host (ADR-0005). The `fmt` service formats the files with Terraform alone, for the agent's sandbox, where that image can't build |
| Root | `infra/*.tf` | Resource group, the four modules, the budget |
| `modules/database` | Neon project, database, role | Its contract is three outputs (Npgsql connection string, the same as a libpq URI for `pg_dump`, database name; ADR-0019) |
| `modules/compute` | Log Analytics (with the saved "API errors" query), environment, `web`, `api`, scheduled jobs | One Container Apps Job per entry in `local.jobs` |
| `modules/domain` | Cloudflare A and `asuid` TXT records, custom domain on `web`, managed certificate | Only created when `app_domain` is set. Waits 60 seconds after creating the TXT record, since Azure checks it at once. Binding the certificate is the wizard's step |
| `modules/backup` | Storage account and container for dumps, lifecycle rule, the job's identity, `job-backup-database` | The job's role on the container is granted by the owner, once (README, "Backups") |
| `modules/email` | Communication Services, Email service and domain, Cloudflare DNS records | Only created when `email_domain` is set. The domain is linked, and sending switched on, only once `email_domain_verified` is true |
| State | Azure Storage, `azurerm` backend | Account name passed by `infra/init.sh`; access by Azure AD role, no account key |
| Providers | `infra/.terraform.lock.hcl` | Versions and checksums for `linux_amd64` and `linux_arm64`. Every `terraform init` (CI, deploy, `init.sh`) runs with `-lockfile=readonly`, so a provider that doesn't match its checksum stops the run |
| Setup | `scripts/setup-hosting.sh` | The steps that need a person. Run by the owner against the real accounts |

`infra.yml` checks formatting and validates the configuration on every PR, with no cloud credentials. Planning and applying against the real environment belong to the deploy workflow below, which runs on `main` only (ADR-0028).

### Release flow (`deploy.yml`)

Why it works this way: ADR-0028.

```mermaid
flowchart LR
    M["merge to main<br/>that changes web/ or api/"] --> P["publish<br/>web and api images to GHCR<br/>tagged with the commit SHA"]
    D["Run workflow<br/>(default: newest published images)"] --> PL["plan<br/>environment: production-plan<br/>SHA on main? tag → digests<br/>terraform plan, printed to the log"]
    PL --> AP{{"approval<br/>environment: production"}}
    AP --> BK["backup<br/>run job-backup-database, wait<br/>(skip_backup skips)"]
    BK --> A["apply<br/>terraform apply<br/>images by digest"]
    A --> C["check<br/>GET /health (web reaches api), up to 3 minutes"]
```

- **Publishing and deploying are separate.** A merge to `main` that changes `web/` or `api/` publishes images; other merges build nothing. Nothing is deployed until someone runs the workflow and approves it.
- **Which images.** With no SHA given, the workflow walks back from the commit it runs on to the first one that has images.
- **Only `main`, and only what was planned.** The plan job refuses a SHA that is not a commit on `main` (GitHub's compare API), then resolves the two images' tags to digests. Terraform gets `image@sha256:…`, and the apply job is handed the same digests. A plan run by hand with only `-var image_tag=SHA` still works, by tag.
- **One mechanism.** A release is `terraform apply` with different images. **Rollback** is the same run with an earlier SHA, unless a migration has run since: the API only migrates up, so the earlier one finds a schema it doesn't know. Going back past a migration means restoring the dump its deploy took as well (`docs/runbooks/restore-database.md`), which loses what members have saved since.
- **Credentials.** Azure trusts a short-lived OIDC token, from two identities (#111, ADR-0028).
  - **Plan's,** `social-tennis-github-plan` (`vars.AZURE_PLAN_CLIENT_ID`), is trusted only from `production-plan` and can only read. It holds Reader, plus the custom role `social-tennis plan` on `social-tennis` for the secret reads azurerm makes, and Storage Blob Data Reader on the state container. It plans with `-lock=false`.
  - **Apply's,** `social-tennis-github` (`vars.AZURE_CLIENT_ID`), is trusted only from `production`. It holds Reader on the subscription, Contributor on `social-tennis` and Storage Blob Data Contributor on the state container.
  - **The resource group is created by the wizard,** and Terraform adopts it with an `import` block.
  - Both environments deploy from `main` only, and `production` needs a reviewer.

  No cloud key is stored in GitHub. The Neon API key (scoped to the one project, once `tighten` has run), the Cloudflare API token (DNS edit on the one zone), the alert email and the Admin addresses are secrets of the `production-plan` and `production` environments, never repository secrets (#104, #113). The setup wizards set them there and never write the two API credentials to `infra/.env`; a local plan or apply takes them from the shell (`infra/compose.yml`). The email domain, the app's domain, and whether each is ready are repository variables. The Terraform state account allows only Entra ID access (no shared keys), with blob versioning and 30-day soft delete.
- **Back up, then apply.** After approval, the database is dumped first (see "Backups" above), and a failed backup means nothing is deployed.
- **The plan is never uploaded**, so `apply` plans again.
- **Migrations** still run when the API starts. The version before serves until the new one is ready, so for a moment it runs on the new schema.
- **The release on an empty database** (#354, ADR-0041) is a one-off, run once after the reset merges, walked through by `scripts/release-fresh-database.sh`: a backup, then the API stopped (its active revision deactivated), production's `public` schema dropped and made again as `tennis`, and only then this workflow, with `skip_backup`, so the API that starts first is the one with `InitialCreate`. In single revision mode Azure keeps the old revision serving until the new one is ready, and keeps it if the new one fails; the old API would have migrated the empty database the old way.
- **The check** requests web's `/health`, which answers 200 only when web reaches the API over the address production uses (#111). It allows three minutes because the first request after a deploy is a cold start of web and then the API. The database isn't touched.

### Uptime (`uptime.yml`, #52)

Between deploys, a scheduled workflow asks production's `/health` at 07:00, 12:00 and 18:00 UTC. That route answers 200 only when web can reach the API.
- **The address:** the repository variable `UPTIME_URL`, else `https://<APP_DOMAIN>` once `APP_DOMAIN_READY` is `true`. It needs no Azure access.
- **A cold start is allowed for:** like the deploy check, it retries for three minutes by the clock, with 20 seconds per attempt, well inside the job's 10-minute limit.
- **When it fails,** it opens an issue labelled `uptime`, assigned to the repository's owner, so GitHub notifies them. A failure while one is open adds a comment. The next check that passes closes it.
- **A manual run with "simulate a failure"** asks `/health/simulated-failure` once, which passes the sign-in gate and answers 404, to show the alert working.
- **Why not an Azure availability test** (owner, 2026-11-28): those run every 15 minutes at the least, keeping a scale-to-zero app awake. GitHub turns off scheduled workflows in a public repository after 60 days with no activity.

### Updating Terraform providers

Because `init` is read-only, changing a provider version is a deliberate step. Edit the constraint in `infra/versions.tf`, then update the lock file and commit it with the change:

```bash
docker compose -f infra/compose.yml run --rm infra sh -c \
  "terraform init -backend=false -upgrade && terraform providers lock -platform=linux_amd64 -platform=linux_arm64"
```

This needs the Terraform registry, which the Docker Sandbox can't reach. The lock file was first generated on a GitHub runner.

## Database and migrations

EF Core migrations live in the API project; **the API applies them on startup** (`MigrateAsync` behind an `EF.IsDesignTime` guard), so `docker compose up` needs no separate migration step. The step is serialized by an advisory lock taken on the `postgres` maintenance database; `Database:MigrationLockDatabase` changes which database holds the lock (ADR-0019). Before scaling past one API instance, migrations must become a scripted step (`dotnet ef migrations script`; ADR-0019).

New migrations are generated in-container — see the [README](../README.md) for the exact commands (README is the canonical command reference; this file doesn't duplicate it).

**One `InitialCreate`, then one per model change** (#354, ADR-0041). The 41 migrations from 2026-08-08 to 2026-12-05 were replaced by a single `InitialCreate`, generated from the model, before the first release with data worth keeping. `Migrations/` holds it, its designer file, the model snapshot, and the `.editorconfig` that marks them generated code. The schema is the model's and nothing more: the old history had also left column defaults the model doesn't hold (`AddColumn`'s fill for rows that existed then, on nine columns), a `NOT NULL` constraint named for a column since renamed, and columns in the order they were added. So SQL that inserts rows names every `NOT NULL` column (`UserAccounts.EnsureAsync`, the e2e suite's `admin.spec.ts`). A database migrated before the reset holds the old history, and the API fails to start on it (its tables exist already): `docker compose down -v` once, in each worktree (README, "Reset the database"). Production starts again from an empty database, once (`scripts/release-fresh-database.sh`, "Release flow" above).

## Testing seam

The default seam, per the spec's Testing Decisions (issue #1): integration tests drive the API **over its HTTP boundary against a real Postgres** — no mocked repositories, no in-memory provider. Anything touching the database is tested this way.

ADR-0010 adds one narrow exception rather than a second general seam. Because endpoint handlers and request validators are directly callable, pure logic **with no `DbContext`** may be unit-tested in `SocialTennis.Api.UnitTests`. That project references no test host, so the boundary is structural: if a test needs the database, it cannot live there. For validators the boundary is stronger still — ADR-0011's `new()` constraint means a validator cannot take a `DbContext` even in principle.

Notifications are off on every test host (`AuthTestFactory` sets `Notifications:Enabled=false`), so no notification email lands among the sign-in emails the tests read. `NotificationsTests` turns them on, each test on a host of its own: it acts over HTTP, then stops the host, which delivers whatever is still queued (ADR-0040), and only then looks at what was delivered. Most of its tests put a recording or failing `INotificationChannel` in place of email through DI alone; one keeps the real email channel and reads the email, and its calendar file, from the capturing sender.

`ScoreTests.DatabaseCommands` caps how many database commands `/auth/me`, Home's Games, a ladder and a members list send in a Club of 16, so a query per Player, Division or Game fails the build. `/auth/me`, which every page asks, sends two: the session, then what the User runs, one query (`ManagerAccess.RolesAsync`).

There are no migration tests now: the old ones ran old migrations' SQL on rows shaped the old way, and went with those migrations (ADR-0041). A migration that changes data gets a test again, on a database of its own taken to the migration before it and back up (as `MigrationDatabase` did, in the history before #354), never on the shared test database, which is only ever at the latest. Test classes run in parallel on it, so SQL that updates every matching row there changes other tests' data mid-run: the `StandingsMode` migration's, replayed there, made Bonus points Leagues Standard (#284).

```mermaid
flowchart LR
    T["api-tests (compose profile)<br/>dotnet test in sdk:10.0"] -->|WebApplicationFactory&lt;Program&gt;| H["in-proc API host<br/>full Program.cs incl. migration"]
    H -->|Npgsql| DB[("postgres service<br/>database: tennis_test<br/>(tests that run a job: their own)")]
    T -->|direct call, no host| U["UnitTests<br/>pure logic only"]
```

### Frontend: Playwright E2E (ADR-0014)

The frontend seam is end to end (ADR-0014). Domain rules stay tested at the API seam above; each feature ticket adds its screen's happy path here. A server action's write is tested in Storybook too, against a scripted API: its stories reach every way the write can go (ADR-0042, below).

```mermaid
flowchart LR
    E["e2e (profile e2e)<br/>mcr.microsoft.com/playwright<br/>npx playwright test"] -->|"project: mock<br/>(screens)"| WM["web-mock<br/>the web image"] --> MA["mock-api<br/>fixed data"]
    E -->|"project: real"| WE["web-e2e<br/>the web image"]
    WE --> A2["api"] --> DB2[("postgres: tennis")]
    E -.->|"real logins: seed the<br/>magic-link token hash"| DB2
    E -->|"arranging, as the persona:<br/>typed client (openapi-fetch)"| A2
    E -->|"mock project:<br/>DOM archives"| AR[/"web/test-results/<br/>chromatic-archives"/]
    AR --> C["chromatic (profiles e2e, storybook)<br/>npx chromatic --playwright"] --> CH(["Chromatic<br/>visual review"])
```

- **Two projects** (#234). `real` runs every spec that does something, against `web-e2e` (the real API and Postgres). `mock` runs the specs that only look, `screens.spec.ts` and `manager-pages.spec.ts`, against `web-mock` (the mock API's fixed data): one test per screen and state, as the person who sees it, on a phone and some on a desktop. Both are the production image, built as `web` is, under their compose hostnames.
- **A British browser** (#275). Every Playwright config (e2e, Storybook's checks, the guides' pictures) sets `locale: "en-GB"` and `timezoneId: "Europe/London"`, and launches Chromium with `--lang=en-GB` (and `LANGUAGE=en_GB`): `locale` alone changes the page's language and its own dates, but a native date or time box follows the browser's language, and only the flag makes it read 05/03/2027 and 18:30. The pages say `lang="en-GB"`; text dates are formatted in en-GB whatever the browser ("5 Mar 2027", `lib/dates.ts`). Chromatic renders snapshots in its own browsers, which can't be given a browser language (its `locale` mode is the same emulation), so date boxes there read MM/DD/YYYY.
- **Phone viewport.** 360×780, touch. The shell specs assert there's no horizontal scroll and that nav targets are at least 44px. **Desktop tests** (#225) run at 1280×800 with `isMobile: false` (`test.use` in a `describe`): `shell.spec.ts` checks the nav is a top bar in the header, with 44px targets and nothing wider than the screen, and again at 768px with five entries and two Players with a long name, and `manager-pages.spec.ts` snapshots the fixed world's Manage, a League's Manager page, its ladder and Admin at that width.
- **Accessibility.** `@axe-core/playwright` fails a test on any *serious* or *critical* WCAG 2.1 A/AA violation. Each page is checked in light mode as its spec passes through it. What keeps the token pairings at AA contrast, in both colour schemes, is the same check on every Storybook story (below).
- **Real-API login without an inbox.** The E2E stack runs the `Log` email provider, so no email is sent. The test submits the real login form, then replaces the newest unused `MagicLinkTokens.TokenHash` for that email with SHA-256 of a token it knows, opens `/auth/verify` with it and presses "Sign in". One test first fetches the link with a bare GET, as a mail scanner would, and checks it still signs in. Everything but delivery runs for real, and the app has no test-only endpoint; this one helper (`takeNewestMagicLink`, `e2e/support/auth.ts`) knows one table name (ADR-0014). A persona with roles is then granted them through the Admin's API. `signInThroughApi` does the same without a browser, for an API session of the persona's own.
- **One typed client** (#291). Every call the suite makes to the API, and the guides' too, goes through `e2e/support/api.ts`: `openapi-fetch` on the generated `paths`, as the app's own client is (contract pipeline, above). `api(session)` is the API as whoever holds that session, `asAdmin()` as the suite's Admin. An answer that isn't a success throws, saying the route, the status and what the API said. Playwright runs the specs without checking their types, so the CI e2e job runs `tsc` over them first (the storybook job's covers them too).
- **A League in a known state, by name** (#291, ADR-0014's amendment of 2026-12-05). A test that only needs a League asks `e2e/support/scenarios.ts` for it, and clicks only through what it asserts. `unstartedLeague` takes its Type, its Club Players, and how many are in or turned down; `startedLeague` takes Division sizes, Teams left out, Games settled (recorded 6–0, or marked not played) and Teams withdrawn. It arranges as the League's own Manager: a new User, signed in through the API, whom the suite's Admin makes a manager of the suite's Club, as the clicks would have. It returns the League, its pages, its Manager and Players as personas, its Teams, its Games and its dates. `persona.signIn(page)` plants `st_session` with an API session in that page's browser, signing them in the first time it's asked, so nobody signs in who a test doesn't become; a second browser reuses the session. Dates are worked out from today: a League began on the first of last month, with a year-long Stage, so a Score can be dated today and the deadline is far off; or, for a test that picks days, its one Stage is the next December wholly ahead, on Greenwich time. Every call makes its own League, Manager and Players, so tests stay safe in parallel. The tests whose subject is the arranging keep clicking: creating and setting up a League, the Start screen, and the golden path from a Player's first Score to the close. Every `leagues.spec.ts` test that only needs a League arranges by name; other specs move when next touched (#291).
- **Readiness.** Compose holds the runner until `web-e2e` and `web-mock`, and through them `api` and `mock-api`, are healthy. `e2e/support/global-setup.ts` repeats the wait against each web's `/health`, which asks its API, and the API's `/health/ready`, for runs that bypass compose's ordering (`--no-deps`, or `E2E_*_URL` overrides). Then the suite's Admin signs in through the API, makes the suite's Club if there's none, and makes sure it has courts 1 to 8, open, for its Socials to pick (#352; `e2e/support/courts.ts`). The workers get the Admin's session and the Club's id in `E2E_ADMIN_SESSION` and `E2E_CLUB_ID`.
- **Visual review (ADR-0015).** Specs import `test` from `e2e/support/chromatic.ts`, which wraps `@chromatic-com/playwright`'s: it archives each mock-project test's final page. Before each capture it waits until the page's streamed content shows: a check that matches hidden elements, such as `getByLabel(…).toHaveValue(…)`, can pass while React still holds the page hidden behind `(app)/loading.tsx`'s skeleton, and the capture was then the skeleton (#337). If it never shows, the test fails. On a page taller than the screen, below the `md` breakpoint, the nav is moved from the header to the end of the shell, in normal flow, just before each capture, so it doesn't cover content (#182); from `md` it is a top bar, captured where it is (#225). The `chromatic` compose service uploads them, in CI from the `chromatic` job, which publishes both projects once e2e and the stories pass. On a PR that job waits for the owner's approval (the `chromatic-review` environment, required reviewers; 2026-12-01), so pushes that aren't ready for review, such as rebases, spend no snapshots, and a newer push cancels the wait. Until then the required "UI Tests" checks aren't reported, so the PR can't merge. On `main` it runs at once (the `chromatic` environment has no reviewers). Chromatic diffs against the accepted baselines and its "UI Tests: social-tennis" check gates the PR (with two projects linked, Chromatic names each check after its project). On `main` both uploads in CI pass `--auto-accept-changes main`, except for a Dependabot merge, whose build waits in Chromatic for review (before anything else is merged) since its PR had none: PRs are squash-merged, and Chromatic didn't carry a PR's accepted baselines to the squash commit, so `main` never had any. The flag isn't in the service's default command, so a local publish never accepts, and a newer push to `main` cancels the `web` run still going there, as on a PR (2026-12-01): merging several PRs in a row tests and publishes only the last, whose build accepts everything since the last accepted one. A commit whose run was cancelled has no build, so a PR based on exactly it compares against an older build until it takes a newer `main`. A Dependabot merge's run has a group of its own and is never cancelled, so its build always lands for review. On a push to `main`, the `changes` job compares against the last commit whose `chromatic` job passed (found through the Actions API), not just the previous commit. So the next merge's run covers any merge whose run was cancelled, failed or skipped. A failed run on `main` publishes nothing: the next merge's run covers it, and re-running it only makes sense when it's the newest run there, since a re-run joins the group and would cancel a newer run (ADR-0015). Dependabot PRs aren't visually reviewed: they get no Chromatic token, so the `ui-tests-dependabot` job reports both projects' checks as passed, described as not run (#158), once the `storybook` job has passed (#232). The real project doesn't snapshot. Nor does anything in dark mode: the stories' accessibility run below checks it. Every snapshot comes from the mock project's fixed data (#234): `screens.spec.ts` and `manager-pages.spec.ts`, each test signing in as one of the fixture's people.

### Component stories: Storybook (#46)

```mermaid
flowchart LR
    SB["storybook (profile storybook)<br/>own node_modules volume<br/>npm run build-storybook (--stats-json)"] --> ST[/"web/storybook-static<br/>+ preview-stats.json"/]
    ST --> AX["storybook<br/>npm run test-storybook<br/>axe on every story, light + dark<br/>drag after drag on the Social list"]
    ST --> C2["chromatic (profiles e2e, storybook)<br/>npx chromatic --storybook-build-dir --only-changed"] --> CH2(["Chromatic Storybook project<br/>light at 360px"])
```

- **What has stories.** Every primitive in `components/ui`, the result-status badges, the score history (#38) and the bottom nav: `*.stories.tsx` beside each component. Components bound to a server action (`PlayerSwitcher`, the Club, Player and League forms, the Team pairing form, #6, the League start form, #7, and the score entry form, #38) have stories too (#189), and they run the real server actions (#288, ADR-0042): `preview.tsx` registers `sb.mock("../src/lib/api/server.ts")`, so only the seam that attaches the session and calls the API is replaced, by `src/lib/api/__mocks__/server.ts`. Its `apiWithSession()` hands the actions the scripted client in `__mocks__/scripted.ts`: openapi-fetch's own client, answered by a middleware rather than the network. A story scripts its replies in `beforeEach` (`scriptApi({ "PUT /clubs/{clubId}/join-link": { status: 204 } })`, cleared when the story is left) and asserts on what the actions sent (`apiCall`) and did (the framework's `revalidatePath` and `redirect` mocks). A call nothing scripted never answers, so a pressed button stays pending, and a Social's list keeps the order its moves showed; `LeagueSetupForm`, `SocialForm` and `StageCloseForm` script the API's 400, so their forms show its messages. The scripted module isn't the mock file itself: a story importing a mock file by its path gets a second copy, whose script the actions never see. `Writes/Server actions` and `StageCloseForm`'s stories take `turnOnJoinLink`, `unpairTeam` and `closeStage` through every way their writes can go, and one story makes the round trip to the words the League's page reads (below). The moved Clubs and Player actions' refusals and confirmations each make that round trip, on `PlayerForm`, `LevelRatingForm`, `ClubCourts` and `Writes/Server actions` (a Club's "Add someone"): the redirect, read back through the page's own declaration (a Club's `ClubNotice` or `MembersNotice`), and the words on screen. So do the League actions', on `LeagueSetupForm`, `LeagueStartForm`, `TeamPairingForm`, `WithdrawalRequests`, `PartnerSwapForm`, `PartnerSheet`, `TieMarkForm` and `Writes/League actions` (the forms that sit in the League's Manager page and the Leagues page), through `LeagueRefusal` and `PartnerMessages` where the page has them. So do the Admin actions' refusals, on `ClubNameForm` and `Writes/Admin actions` (the Admin page's sheets), through Admin's `AdminRefusal`; and the Game actions', all on `Writes/Game actions`, which renders the score, arranging, subs, availability and usual week forms, through the Match screen's `GameNotice` and the other pages' declarations. And so do the Social actions', each on its own component (`SocialForm`, `SocialSettingsCard`, `SocialManagers`, `SocialWeekActions`, `SocialListAdd`, `SocialListPlanner`, `SocialReplies`, `SocialDrawCard`, `SocialScoreSheet` and `SocialAddGame`), through the Social pages' own notices (`SocialNotice`, `WeekNotice`, `ReplyNotice`, `SocialScoreNotice`). From the Leagues on, a page's own forms get a stories file per area, `Writes/<area> actions` (#288, owner 2026-12-07); a Club's page's two stay in `Writes/Server actions`. The Social screens' parts have stories (`SocialForm`, `SocialList`, `SocialListPlanner`, `SocialListAdd`, `SocialWeeks`, `SocialWeekSummary`, `SocialWeekActions`, `SocialDrawCard`, `SocialNight`, `SocialBoard`, `SocialScores`, `SocialScoreSheet`, `SocialAddGame`, `SocialManagers`, Manage's `ClubSocials`). Dragging is checked in `socials.spec.ts`, with Playwright's mouse and touches through Chrome's DevTools protocol, a swipe that scrolls past the list too: in a story, user-event's synthetic pointer events didn't finish a drop. Drag after drag while the saves are still going is checked on `SocialListPlanner`'s story, whose saves never end, the same way (below). Manager and Admin pages are snapshotted from the E2E suite instead (#187).
- **Setup.** `@storybook/nextjs-vite` with `nextjs.appDirectory` (mocks for `next/link`, `next/form`, `usePathname`). `preview.tsx` imports `globals.css` and sets the font variables the root layout would.
- **Modes.** Each story is snapshotted once, in `light` at 360px. What changes from the `md` breakpoint (the navigation, #225) adds a second, `desktop`, at 1280px. Dark isn't snapshotted, to save on Chromatic's allowance: the accessibility run below checks every story in it (ADR-0015).
- **A second Chromatic project.** Chromatic keeps Storybook and Playwright builds in separate projects linked to the same repo, so the upload uses `CHROMATIC_STORYBOOK_PROJECT_TOKEN`, and each project posts its own checks. Until that secret is set, CI builds the stories and skips the upload.
- **Not in the app.** `.dockerignore` keeps `.storybook/`, the stories and every `__mocks__/` folder, the scripted client included (and the mock API), out of the production image, so `next build` doesn't type-check them; the CI job's `tsc` covers them. Nothing the app's routes import reaches them either, so `next build` bundles none of them even where they're on disk.
- **TurboSnap** (2026-12-01, ADR-0015 amendment). The Storybook upload passes `--only-changed` (with `--storybook-base-dir web`, since the stats file's paths start at `web/`): Chromatic reads `storybook-static/preview-stats.json`, which `build-storybook` writes (`--stats-json`), and snapshots only the stories a change can reach. The others are copied from their baselines at a fifth of a snapshot's cost. A page that no story imports reaches none. A change to `.storybook/preview.tsx` or anything it imports, such as `globals.css`, turns TurboSnap off for that build and tests every story. So does a lockfile change it can't trace, anything in `web/public` (served beside the stories), or a story mock in `__mocks__` (`sb.mock` swaps it in at run time; the scripted client beside it answers every story's server actions, so it should test them all too). Neither of those last two is in the import graph, so both are `--externals`. A change to the server actions (`web/src/lib/actions.ts`) alone tests none: it's `--untraced`, since more than half the story files import it and it draws nothing. Nor does a change to a file the stories reach only through it, as `lib/writes/index.ts` (`lib/writes/core.ts` is traced: the pages' notices import it too). CI fails the job if the stats file is missing, since Chromatic would only warn and snapshot everything. Every call to Chromatic in CI passes `--ci`: the CLI runs in the `chromatic` container, which has no `CI` variable, and Chromatic makes TurboSnap available only once a project has 10 builds from CI; until then it captures every story, saying "TurboSnap not available for your account". The Playwright project has no such graph, so it still snapshots each test. To try a change locally: `npx chromatic trace <file> --storybook-base-dir web --stats-file storybook-static/preview-stats.json` in the `chromatic` service. From a worktree, mount the main repository's `.git` at its own path (`-v <repo>/.git:<repo>/.git`), since the worktree's `.git` file points there.
- **Accessibility** (#232). `npm run test-storybook` serves `storybook-static` with `vite preview` and opens every story in the index, in light and dark at 360px (`storybook-tests/a11y.spec.ts`, its own `playwright.storybook.config.ts`, no app needed). It waits for Storybook's `storyFinished`, so a play's open sheet or list is checked open, and a play that throws fails. Then the e2e suite's `expectNoSeriousA11yViolations`. `UI/On a card` draws the primitives on a card, the stricter background in dark mode. `storybook-tests/drag.spec.ts`, in the same run, drags names on `SocialListPlanner/Drag The Whole Name` with the mouse, then a finger, each while the last one's save is still going, and checks each drop lands and is announced (the owner's review of #349: the second hung). In CI it runs before the upload to Chromatic: a failure leaves the required `UI Tests: social-tennis_storybook` check unreported, so the PR can't merge, and the job that reports that check on Dependabot PRs waits for this one to pass.

The test host runs the real `Program.cs` — including startup migration — against a separate `tennis_test` database on the same Postgres service, so tests are isolated from dev data but identical in behaviour. Test classes share it, except those that run a job, which works on every row there is: each of those has a database of its own (`OwnDatabase` on its factory), such as `tennis_test_jobs`.

`OpenApiContractTests` uses the same host but asserts on the **generated OpenAPI document** rather than on any one endpoint: that no 2xx JSON response is a bare array (ADR-0012), and that every operation outside a short anonymous allow-list both declares a 401 and answers an anonymous call with one (ADR-0017). This is where repo-wide contract rules get enforced when no type-level mechanism can express them; it tests the published wire surface, so it holds regardless of how the C# is written.

## CI

Seven GitHub Actions workflows: `api.yml` and `web.yml`, one per half of the repo (ADR-0002); `infra.yml` for Terraform; `review.yml`, Claude's review on request; `pages.yml` for the how-to guides and wireframes; `deploy.yml`, the release flow above; and `uptime.yml`, the uptime check (#52). In the three check workflows (`api`, `web`, `infra`) every step is a `docker compose` invocation with the same images and commands as local dev — nothing runs bare on the runner. They run on every PR and every push to `main`; a first `changed paths` job in each decides whether the others have anything to do:

```mermaid
flowchart LR
    subgraph apiwf ["api.yml — api/**, compose, contract inputs"]
        T0["format<br/>dotnet format --verify-no-changes"]
        T1["integration-tests<br/>docker compose run --rm api-tests<br/>+ list the changed lines no test reached"]
        T2["client-drift<br/>up api → regen client → git diff --exit-code"]
        T6["image-scan<br/>docker compose build api<br/>→ scripts/scan-image.sh (Trivy)"]
    end
    subgraph webwf ["web.yml — web/**, api/**, compose"]
        T5["lint<br/>npm run lint (eslint)<br/>+ npm run dead-code (knip)<br/>+ npm run format:check (prettier)"]
        T3["build<br/>docker compose build web<br/>+ assert no mock code in the image<br/>+ size of the browser files<br/>+ scripts/scan-image.sh (Trivy)"]
        T4["e2e<br/>tsc over the specs, then<br/>docker compose --profile e2e run --rm e2e<br/>keeps the screens' archives (artifact)<br/>report uploaded on failure"]
        T7["storybook<br/>build-storybook + tsc + axe on every story, in the storybook service<br/>keeps the build (artifact)"]
        T9["chromatic, after e2e + storybook pass<br/>on a PR: waits for approval (chromatic-review)<br/>chromatic --ci --playwright; chromatic --ci --storybook-build-dir --only-changed"]
        T4 & T7 --> T9
    end
    subgraph infrawf ["infra.yml — infra/**"]
        T8["validate<br/>terraform fmt -check, init, validate<br/>in the infra toolbox image"]
    end
    subgraph reviewwf ["review.yml — on request"]
        R1["review<br/>Claude reads the PR and comments"]
    end
    PR[Pull request / push to main] --> apiwf & webwf & infrawf
    LBL["claude-review label on a PR"] --> reviewwf
```

**Every check reports on every PR** (ADR-0029). The three check workflows have no `paths` filter: each job is skipped with `if`, which reports as skipped and satisfies a required check. So the `api`, `web` and `infra` job names above are safe to make required checks on `main`. The jobs run unless `changed paths` explicitly says there is nothing to do, so a failed or cancelled detector runs everything. And when e2e is skipped, a `chromatic-skip` job runs `chromatic --skip` for each Chromatic project that has a token, so Chromatic's "UI Tests: <project>" checks still report.

**Merging to `main`.** Branch protection requires eight checks of everyone but admins: `format and analyzers (dotnet format)`, `integration tests (HTTP vs real Postgres)`, `OpenAPI client drift`, `lint (eslint)`, `production image build (next build)`, `e2e (Playwright, mocked + real API)`, `UI Tests: social-tennis` and `UI Tests: social-tennis_storybook`. A ruleset on the default branch adds the rest: changes arrive by pull request with a code owner's approval and are squash-merged; the branch can't be deleted or force-pushed; and a CodeQL alert at error level, or a security alert of high severity or above, blocks the merge. `.github/CODEOWNERS` names the owner for every file. CodeQL runs as GitHub's default setup (no workflow file), on Actions, C# and JavaScript/TypeScript. Default setup also reads the model packs in `.github/codeql/extensions/`, which tell its queries what they can't see for themselves: `csharp-models` makes `LoggingEmailSender.MaskAddress` a barrier (`barrierModel`, kind `file-content-store`, the only kind `cs/exposure-of-sensitive-information` reads), so the masked address in the dev email log isn't reported as the address (CodeQL alerts #3, #4).

**Image scan** (#114). Both production images are scanned as CI builds them: `web` in the build job, `api` in its own `image-scan` job. `scripts/scan-image.sh` runs Trivy from its official image, pinned by digest (ADR-0029). It fails on a **critical** vulnerability **that has a fix**; anything without a fix, or below critical, is reported only by Dependabot alerts and the monthly base-image PRs. An accepted finding goes in `.trivyignore.yaml` with a statement and an `expired_at` review date, after which Trivy stops honouring it and the scan fails again. The scan runs when its app's files change, so a vulnerability published later shows up on the next PR that touches that app, or the next base-image PR. Locally: `docker compose build api && scripts/scan-image.sh social-tennis-api`.

**Infrastructure.** `infra.yml` runs `terraform fmt -check` and `terraform validate` in the toolbox image when `infra/` changes, with the same always-reports structure as the other two.

**How-to guides and wireframes on GitHub Pages.** `pages.yml` publishes `docs/ui/` to <https://l1em1on1.github.io/social-tennis/> on every push to `main` that changes that folder: the guides (#251) from the root, and the wireframes at `phase-1-wireframes.html`. It copies static files and builds nothing: one job uploads them, and a second deploys them, since a deploy in the same job could look for the upload before GitHub listed it. It reports no check on pull requests.

**Code review.** `review.yml` has Claude (Opus at high effort, through `anthropics/claude-code-action`, pinned by commit SHA) review a pull request when someone with write access adds the `claude-review` label (the owner, or the agent when asked), and comment on it directly (ADR-0029). It reviews against `CLAUDE.md` and the documents it points to: bugs and security first, then the project's rules, the clean-code rules (`docs/agents/clean-code.md`, ADR-0043) among them on the lines the PR changes, then tests. A finding on a line the PR changed is a comment on that line. Every other finding is listed with its `path:line` in the single summary comment. The job removes the label as it starts, so adding it again asks for a re-review. A step before the review writes the PR's earlier line comments (the bot's and collaborators') to `pr-context/`, so a re-review doesn't repeat open findings. It is advice, not a gate: its check should not be required, a run that fails (a usage limit, or a rejected token) ends green with a comment giving Claude's error and what to do about it, and it builds and runs nothing from the repository. `AGENTS.md` gives Codex, ChatGPT's reviewer, its rules, for a review asked for in a comment; it isn't part of `review.yml`.

It bills the owner's Claude subscription through an OAuth token (`claude setup-token`), never API credits. Each run reports what it used (#176). The job summary gets a table of tokens per model, from the result message's `modelUsage`, which unlike `usage` counts subagents and compaction. It also shows the turns and the duration. Claude's summary comment from that run gets a one-line footer with the totals. The dollar figure in the table and the footer is what those tokens would cost at API prices, not a charge. A review that ends without a summary says so on the PR, with the number of line comments it left, the run's link, and the footer when Claude Code recorded usage, so a passed check alone is never taken for a clean review (#361). If GitHub can't list the PR's comments, the step warns in the job and says nothing on the PR, so a failed lookup never reads as a review that posted nothing. A review that fails has its own comment. Only these numbers are read from the run's output. The token is a secret of the `review` environment, deployable from `main` only. The workflow runs on `pull_request_target`, so its definition and Claude's configuration (`.claude/`, `CLAUDE.md`) always come from `main`. The PR's files are checked out, without credentials, into `pr-head/` for Claude to read. It runs only for branches of this repository (not forks, not Dependabot's PRs, not drafts), with tools limited to reading files, reading the PR and commenting, and it posts with the workflow's own token. Until the token is set, it says so and passes. Since 2026-12-02 GitHub runs `pull_request_target` in a public repository only where an Actions policy allows it, so a repository policy allows it for `review.yml` alone (ADR-0029). The one-time setup, that policy included, is in the workflow's header.

**Build hygiene.** `api/Directory.Build.props` turns warnings into errors with the recommended analyzers, and `api/.editorconfig` holds the C# style rules `dotnet format` checks, and the rules that make an unused private member or parameter a build error. It lives under `api/` because the compose services mount `./api` alone. EF Core's generated migrations are marked `generated_code`. ESLint runs in its own job because `next build` no longer lints, and a warning fails it, an unused variable's included. The same job runs Knip (`npm run dead-code`, `web/knip.json`), which fails on a file, an export or a dependency nothing uses, and checks the web code's layout with Prettier (`npm run format:check`, ADR-0037): width 140, Tailwind classes sorted by `prettier-plugin-tailwindcss` from `src/app/globals.css`, and `eslint-config-prettier` last in `eslint.config.mjs`. `npm run format` fixes it, in the `web` compose service, after `npm ci`. The generated client is left alone (`web/.prettierignore`). The one-off reformat is listed in `.git-blame-ignore-revs`, which GitHub's blame reads; locally, `git config blame.ignoreRevsFile .git-blame-ignore-revs`.

**What a job summary adds.** The API tests run with coverage, and `scripts/untested-lines.sh` lists the lines a change adds or edits that no test reached. `api/coverage.runsettings` leaves out the migrations, and the Social draw's search, which coverage would slow past its test's time limit. The web build gives the gzipped size of the JavaScript and CSS browsers can download. Both are there to read: neither fails the job.

**A flaky e2e test fails the run.** CI retries a failed test once, to tell a flaky test from a broken one, and `failOnFlakyTests` fails the run either way.

**Dependency updates.** Dependabot (`.github/dependabot.yml`) opens monthly grouped PRs, minor and patch versions only, for npm, NuGet, GitHub Actions, the Docker base images, the Terraform providers and the compose images (#113). Major versions are ignored and taken by hand; a vulnerability still raises a Dependabot alert. The Playwright image is excluded, because its tag must equal the `@playwright/test` version: bump it, and its digest, by hand on the npm PR.

**Actions are pinned by commit SHA**, with the version in a comment (`uses: actions/checkout@<sha> # v5.1.0`; ADR-0029); Dependabot updates both. The post-deploy check uses the runner's own `curl`.

## Pins

Each version is pinned in the file that uses it: `web/package.json`, the `.csproj` files, the Dockerfiles, the compose files, `infra/versions.tf`, the sandbox kits (`.sbx/kits/`) and the scripts. A pin's reason is a comment beside it, except in `web/package.json`, whose reasons are listed below. Dependabot moves them monthly (#113), one grouped PR per ecosystem (`.github/dependabot.yml`). It can't see an image named in a script or in Terraform, a CLI extension, or anything in `.sbx/`. Each of those pins says so beside it, and is bumped by hand.

**Bumping a digest-pinned image** (#25). Each `FROM` in the Dockerfiles, and each compose `image:`, is `tag@sha256:digest`: the tag says what it is, the digest fixes the exact image. Compose's SDK and Node images are the Dockerfiles' own, so tests run on what builds the release. Dependabot's `docker` and `docker-compose` updates each open a PR that moves both; CI builds and tests it like any change. By hand: `docker buildx imagetools inspect <image>:<tag>` prints the current digest (the `Digest:` line); put it after the tag, then run the API and E2E suites. Keep the tag, never a digest alone, so a reader and Dependabot both know what is pinned.

**Adding or bumping a NuGet package.** Each project's `packages.lock.json` fixes the version and hash of every package it restores, the ones it names and the ones those bring in. A container's restore and `api/Dockerfile`'s fail (`NU1004`) if it doesn't match the project file. After changing a project's packages, run `docker compose run --rm --no-deps api-tests dotnet restore --force-evaluate` and commit the lock files. Dependabot's PRs update them.

**`web/package.json`'s pins and overrides,** whose reasons JSON can't hold:

- `@playwright/test` equals the Playwright image's tag in `docker-compose.yml`, where the browsers are (`.github/dependabot.yml` says how the two move).
- `@dnd-kit/react` and `@dnd-kit/dom` are exact: before 1.0, a minor version may change the API.
- `esbuild` is exact: it bundles the mock API, and Storybook and Vite take the same copy.
- The other exact pins (Next.js, React and `eslint-config-next`, Storybook and Vite, msw and openapi-msw, chromatic and `@chromatic-com/playwright`, `@axe-core/playwright`, knip, pg and `@types/pg`) were added exact, with no reason recorded. Dependabot moves them as it does the rest.
- Prettier and its plugins (ADR-0037): a new version can change the layout, so run `npm run format` on their Dependabot PR's branch: CI's lint job only checks the format.
- The `js-yaml` override clears a CVE in openapi-typescript's dev chain. `@typescript-eslint/typescript-estree`'s `minimatch` is overridden to 11 (no fixed 10.x, #133). Storybook's docgen plugin (`@joshwooding/vite-plugin-react-docgen-typescript`, held at 0.7.x by `@storybook/react-vite`) has its `glob` overridden to 14, which brings a fixed `minimatch` (Dependabot alerts 31 and 36; no fixed 13.x); the plugin only calls `globSync`, which 14 keeps. Each override goes once its parent ships a fixed version: for the docgen plugin, when Storybook takes its 0.9 line, which has no `glob`.

## Where this goes next

The work queue is [#128](https://github.com/l1em1on1/social-tennis/issues/128).
