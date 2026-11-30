# Architecture

> **Maintenance contract**: this document describes the system *as built* and must change in the same commit as the code that invalidates it — see `CLAUDE.md` ("`docs/architecture.md` moves with the code"). If a diagram here disagrees with the code, the document is wrong: fix it with the change that made it wrong.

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
    A-->>W: 200 { userId, email, admin, manages, managesClub } and { players: [{ id, name, clubs }], page }
    W->>A: GET http://api:8080/clubs (openapi-fetch, typed)
    A->>P: SELECT ... FROM "Clubs" (EF Core)
    P-->>A: rows
    A-->>W: 200 JSON { clubs: [{ id, name }], page: { total } }
    W-->>B: HTML (server-rendered)
    Note over B,A: The browser never talks to the api service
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
- **Two gates on the web side**: `src/proxy.ts` (Next 16's renamed middleware) redirects visitors with no session cookie to `/login` (except the auth pages, `/health` and the privacy notice, `/privacy`) — a presence check only; real validity is enforced per request by the API's `SessionToken` Bearer scheme, and a 401 sends the page back to `/login`.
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
  - **Per address, 202 and no email.** An address holding `Auth:MaxLiveMagicLinksPerAddressAndClient` (default 5) unused, unexpired links from this client, or `Auth:MaxLiveMagicLinksPerAddress` (default 10) from every client together, gets the usual 202 but no new email (ADR-0026). A link stores a SHA-256 of its client's key (`ClientHash`), not the address. The count and the insert run under a per-address advisory lock (class 1160004), so concurrent requests can't each slip in under the quota. An expired link stops counting the moment it expires.
  - The compose stack raises the per-client limit to 1000, because the E2E suite signs in from one container (ADR-0026).
- **Delivery seam**: `RequestMagicLink` knows only `IMagicLinkSender`. Its one implementation writes the sign-in email and hands it to `IEmailSender` (`Email/`), the single seam for all email. The provider behind it is chosen by configuration alone: `Email:Provider` is `Log` by default (the email, link included, is written to the API log; ADR-0026) or `AzureCommunicationServices` (ADR-0020), which also needs `Email:FromAddress` and `Email:AzureCommunicationServices:ConnectionString`. A real provider with settings missing stops the API starting, and so does `Log` outside Development unless `Email:AllowLogProvider` is `true` (#107), which only the compose stack and Terraform's no-email path set. Tests substitute a capturing `IEmailSender` and read the link out of the email.
- **A failed send is a 503, and retryable**: providers throw `EmailDeliveryException` when the mail service refuses the email. The handler then deletes the link it had just stored and answers 503 (ADR-0026); the login page says nothing was sent and offers the form again. "Refuses" includes not being reachable: the Azure client is given one retry and a ten-second timeout. A send that ends any other way (the caller gone, a bug) removes the link too, and stays a 500, which the login page reports as a fault on our side, never as a bad address. The Azure provider returns once the service has accepted the email, not once it has been delivered, so a bounce is not seen here.
- **Opening the link redeems nothing** (ADR-0026): `/auth/verify` is a page with a "Sign in" button; the token is redeemed by that button's POST (a server action), which sets the cookie.

## Errors, health and time

- **Every error has a ProblemDetails body.** `AddProblemDetails` with `UseExceptionHandler` (outside Development, where the developer exception page already answers in the same format) covers unhandled exceptions; `UseStatusCodePages` fills in bodiless 4xx/5xx such as the authorization 401 and the rate limiter's 429.
- **Two health endpoints**, both anonymous. `GET /health` says the process is up and runs no checks, so it never touches the database: it is for a host's liveness probe (ADR-0019). `GET /health/ready` adds "migrated and can reach Postgres" (`AddDbContextCheck`); compose healthchecks and the E2E runner use that one.
- **Logs are JSON outside Development** (#115): one object per line from the built-in JSON console formatter, with scopes, so each line carries its `RequestPath` and `TraceId`. In Azure they land in Log Analytics (`ContainerAppConsoleLogs_CL`, the line in `Log_s`, 30-day retention), where the saved query "API errors" (`azurerm_log_analytics_saved_search.api_errors`) lists errors and crashes from the API and its jobs, with the request path and trace id read from the scopes when there are any. Rows without scopes (startup, jobs) and the runtime's plain-text "Unhandled exception" crash output are kept. `LoggingTests` signs in, uses the session and signs out with every category at Trace, and fails if the link's token or the session token appears in any line. The `Log` email provider writes the link on purpose and is never the production setting (#107).
- **One clock.** `TimeProvider` is registered once and injected into handlers and the session scheme; nothing calls `DateTimeOffset.UtcNow` (ADR-0016). Tests can replace it to stand either side of a deadline.

## Web app shell

The web UI is built on one foundation (ADR-0014), so feature tickets add screens, not plumbing.

- **Design tokens** — `src/app/globals.css`: semantic colours (`bg`, `surface`, `fg`, `fg-muted`, `border`, `accent`, `success`, `warning`, `danger`, `info`, each with a `-muted` background) as `:root` custom properties with a `prefers-color-scheme: dark` override, exposed to Tailwind 4 through `@theme inline`. The default palette is cleared (`--color-*: initial`), so a raw colour utility doesn't exist. Fonts come through `next/font`: Figtree for text, Geist Mono for the score history, and Big Shoulders (`font-display`, with its optical size axis) for the app's name, page and card titles and a Game's score. The look is Hard court (#254, ADR-0014 as amended): a pale blue page, the court's blue (`court`) under the header and every card's title, each ruled with a white line, ball yellow (`ball`) for the main action, and blue (`accent`) for links, secondary buttons and marks. Corners are squared off (`rounded-md`); badges and round icon buttons stay round. The header's parts on the court take its colours through the `on-court` utility. The ball mark (`components/shell/ball-mark.tsx`) is in the header, on the login and sign-in pages and in the app icon.
- **Owned primitives** — `src/components/ui/`: Button/ButtonLink, Field + Input, Select (native), Combobox (type a name, pick from the list; the ARIA combobox pattern, for choosing a partner, #6), Card, Badge, Sheet (native `<dialog>` + `showModal()`; its trigger can be an icon button), EmptyState, ErrorState, Skeleton/SkeletonGroup, Icon (a few owned 24px stroke icons) and IconButton (#224: 44px, named by its `label`, for an action on a list row's line; with a `word` under the icon where it isn't plain alone, #255), ButtonStack and ButtonRow (#255: 16px between buttons one above another). Beside names, a Division is `src/components/division-mark.tsx`: its number in a ring, read out as "Division 1" (#255). **Every interaction shows it is working:** a form with a server action submits through SubmitButton (or SubmitIconButton, on a list row), which shows a Spinner and is disabled while the action runs (`useFormStatus`), so a second press sends nothing; ButtonLink and the bottom navigation show a Spinner through LinkPending (`useLinkStatus`) from the tap until the next page arrives. A new form or link uses these, not a bare `<button>` or `<Link>`. Domain badge: `src/components/result-status-badge.tsx` (played, retirement, walkover, void, pending). Stepper (− and +, for Score entry: no keyboard, nothing mistyped). Tap targets are at least 44px (`min-h-11`).
- **Shell** — the `(app)` route group's layout: a header with the app name, the main navigation (Home, Leagues, Profiles; Manage for whoever manages a Club or a League, Admin for Admins) and the "Playing as" switcher, then the page. The navigation is in the header in reading order. On a phone it is the bar of tabs fixed to the bottom of the screen; from the `md` breakpoint (768px, #225) it is a top bar in the header, icons only up to `lg` (1024px, labels still read out) so it fits a tablet held upright; from `md` a long "Playing as" name is cut short, in full on hover. Content is a phone's width below `md` and up to `max-w-5xl` above it, where Home, the Leagues list, Manage, a League's Manager page, the ladder and Admin lay out in columns. Forms, the Match screen, Profiles and the join page stay a centred `max-w-2xl` column (`components/shell/page-column.tsx`). `loading.tsx` streams a Skeleton fallback, `error.tsx` an ErrorState whose retry re-fetches the segment; `app/error.tsx` catches what the shell layout itself throws (a failed `/auth/me`), since a segment's boundary sits inside its layout; `app/not-found.tsx` also answers role-refused pages.
- **Acting Player** — the `st_player` HttpOnly cookie, set by the `switchActingPlayer` server action only to an id the User holds; `getViewer()` falls back to the first Player.
- **Players and Clubs** — `getViewer` reads the User's Players from `GET /players` (oldest first; the first is the Acting Player until one is chosen). A User with no Player is asked for their name on Home, or on a Club's join page (`POST /players`); Profiles adds Players and edits their Name, Gender and Level (`PUT /players/{playerId}`, which replaces all three). These routes are scoped to the caller: another User's Player answers 404. Gender and Level are optional, since the first sign-in asks only for a name; Level (1 to 5) is informational and nothing computes from it.
- **Player Rating** (ADR-0007) — every Player starts at 1 and only a manager of a Club the Player is in, or has asked to join, may change it (`PUT /players/{playerId}/rating`, 1 to 10000). The web app hides Rating for now (#161): no page shows or edits it, though Manager responses still carry it. The holder's routes carry no Rating and `GET /players` doesn't return it; nothing derives it.
- **Players a Manager adds** — on Manage one "Add someone" form (#224) takes an email and an optional name: without a name it pre-approves the email (`POST /clubs/{clubId}/invites`), with one it adds a Player by name and email (`POST /clubs/{clubId}/players`) for someone who may never have signed in. Adding also lets in the Players the email's User already holds, as pre-approving does (`ClubAdmission.LetInAsync`, shared by both), and a name that User already holds, in any case, adds no second Player: that one is let in and returned with 200, not 201. The Player is a member at once and is held by the User for that email: a User row is made if there is none (`Authentication/UserAccounts.cs`), exactly as asking for a sign-in link makes one, and whoever signs in with that address finds every Player added for it. The new Player joins the Manager's Club, and any other Club that had itself invited the email: a Manager's add doesn't reach the login's other Clubs (#110, `ClubAdmission.AdmitNewPlayerAsync`). The Manager's list groups Players by the login holding them and marks logins nobody has signed in with.
- **Joining a Club needs a Manager.** A Player asks through the Club's join link (#222, ADR-0032): one shared link per Club, `/join/{code}`, that a Manager turns on (`PUT /clubs/{clubId}/join-link`, which keeps a link that's on), resets (`POST …/join-link/reset`, a new code: the old link stops working) and turns off (`DELETE …/join-link`) on Manage. Every Club's link starts off. The page names the Club (`GET /join-links/{code}`), and its button asks for the Acting Player (`PUT /join-links/{code}/members/{playerId}`, idempotent), which creates a Pending membership; opening the page asks nothing. A link that's off, reset or unknown is the same 404. Signed out, the proxy sends the visitor to `/login?join={code}` (and, for a session the API no longer honours, passes the code to the page as `x-join-code`, so `getViewer`'s 401 redirect keeps it), the sign-in request carries the code (`MagicLinkRequest.Join`, shape-checked), the emailed link ends `&join={code}`, and the verify page redirects back to `/join/{code}`. Home lists no Clubs: a Player in none is told to ask their club's manager for the link, or to add their email, and one waiting sees that. `GET /clubs` lists the Clubs the caller has a role in, every Club for an Admin, and refuses anyone who has none (ADR-0034). A Manager sees it on Manage (`GET /clubs/{clubId}/members`) and approves (`PUT …/members/{playerId}/approval`) or declines (`DELETE …/members/{playerId}`). Or the Manager invites an email ahead of time (`POST /clubs/{clubId}/invites`). An invite is single-use (#164): it lets in the Players its User already holds, or the first one they add, and is deleted as it does, so it exists only while that User holds no Player. From then on, every Player that User adds, or that asks, is a member of each Club the User is in, i.e. holds an approved member of; a waiting request doesn't count. A Player a Manager adds joins that Manager's Club, and any other only by that Club's own invite for the email (#110). This isn't guarded against (CONTEXT.md, Club; owner, 2026-11-19). No email is sent for an invite. A Manager can remove a member and withdraw an unused invite (`DELETE /clubs/{clubId}/invites/{inviteId}`). A Player can leave, or take back a waiting request, from Profiles (`DELETE /players/{playerId}/clubs/{clubId}`); coming back means asking again. The `UseUpJoinedInvites` migration deleted the invites that had already let someone in: those whose User holds a Player in the invite's Club. Whenever a User gets into a Club (an approval, an invite, a Manager adding a Player), their requests still waiting there are approved too (`ClubAdmission.ApproveWaitingAsync`). Every write that decides admission for an email (invite, ask, add a Player, approve, remove) runs in a transaction holding a Postgres advisory lock on that email (`Membership/ClubAdmission.cs`), so concurrent requests can't each miss the other's row. Approving a request and an invite turning waiting requests into memberships are conditional updates, so a request withdrawn at that moment is a 404 or skipped, never a 500. A login can't add a Player itself once it holds 10 (`Player.MaxPerUser`; the `POST /players` is a 409 `player-limit`). Players a Manager added for its email count towards the 10, and a Manager adding a Player is never refused (#109). Names and email addresses refuse control characters (`Validation/TextRules.cs`), and a Gender outside the list is a 400.
- **Leagues** (`Features/Leagues/`, issue #5) — a Manager creates a League for a Club on Manage → New league (`POST /clubs/{clubId}/leagues`): Name, League Type, League Structure, start and end dates (`DateOnly`, a Postgres `date`: calendar dates in the Club's zone, ADR-0016), Stage length (a count of weeks or calendar months), roll mode (Divisional only) and Score format (6 or 9 games a Set, one Set or best of three, and for best of three whether a Match Tiebreak decides). Stage length and Score format are EF Core complex types, columns on the `Leagues` row. The request validator refuses Foursomes + Knockout, a Match Tiebreak on a one-Set Game, and a roll mode missing on Divisional or given on Knockout; the setup form mirrors those rules. A Player's Leagues page (`GET /players/{playerId}/leagues`, the holder's only) lists the Leagues at Clubs they are an active member of: the ones they are in and the ones they could join, with their own Join Request on each. A Player removed from a Club, or who left it, no longer sees its Leagues (#109); leaving a running League is a Withdrawal (#21, below). They ask to join (`POST /leagues/{leagueId}/join-requests`): 404 for a League at a Club they aren't a member of, 409 for a second ask, whatever became of the first. A Manager's League page (`GET /leagues/{leagueId}`) approves or rejects requests (`PUT …/join-requests/{playerId}/approval` or `/rejection`) and adds a Club member straight in (`PUT …/participants/{playerId}`). It also renames the League (`PUT /leagues/{leagueId}`, #153), at any point, with the same name rule as creating (`LeagueNameRules`); nothing else changes. Whether the League allows Substitutes (#11, `Leagues.SubstitutesAllowed`) is set at creation (`substitutesAllowed`, allowed when left out; Leagues from before #11 allow them too, by the column's default) and changed at any time, even after the start (`PUT /leagues/{leagueId}/substitutes` with `{ allowed }`, the `LeagueManager` policy, under the League's results lock); `GET /leagues/{leagueId}` returns it. It removes a participant (`DELETE …/participants/{playerId}`, #159), under the same per-League lock. Once the League has started (#7), removal is refused only for a Player whose Team is on the ladder or in a Game (409 `on-the-ladder`): leaving mid-season is a Withdrawal (CONTEXT.md, #21). Players left out, or who joined after the start, can still be removed. Removal also deletes the Player's approved Join Request, so they may ask again; a rejected one stays. Every participant has a `JoinedAt`: the request time when approved, the add time when added (or the request time, if they had asked). A rejected request is kept, so the Player sees it. Writes to a League's requests, participants and Teams run under a per-League advisory lock (`Features/Leagues/LeagueEntry.cs`). Advisory-lock classes: 1160001 per-email admission, 1160002 per-League entry, 1160003 role changes (`Roles/AdminRoleRules.cs`), 1160004 per-address sign-in links (`Features/Auth/AddressLock.cs`), 1160005 per-League results (`Features/Games/GameScores.cs`, #10), 1160006 per-Player default times (`Features/Players/DefaultTimesLock.cs`, #276).
- **Teams** (`Features/Leagues/LeagueTeams.cs`, #6) — every participant comes and goes through one module, so the Team rules hold on every path (approve, add, remove). In a singles League a participant is a Team of one. In a doubles League they start without a partner, and the Manager pairs two of them on the League's page (`POST /leagues/{leagueId}/teams`) or breaks a Team up (`DELETE …/teams/{teamId}`): both stay in the League, unpaired. Removing a paired Player leaves their partner unpaired. A Player can also ask to join a doubles League with a partner (`partnerId` on `POST /leagues/{leagueId}/join-requests`), picked by name from `GET /leagues/{leagueId}/partners?playerId=`: the Club's members not in a Team or a waiting request there, names only. Approving that request, or the Manager adding the Player who asked, puts both in as a Team (`LeagueEntry.ApproveAsync`, which also pairs a partner already in without one, and refuses one already in a Team). The partner sees it (`partnerRequest`), and either of them takes it back while it waits (`DELETE …/join-requests/{playerId}`, addressed by the Player who asked). A rejection stops only the asker. Asking, and being named, are refused while a Player is in another waiting request. The Leagues page shows a refusal about the partner from `?error=`. A Foursomes participant is a Team of one too, never paired (ADR-0036); the `FoursomesSides` migration gave existing ones theirs. A participant references their Team through `(LeagueId, TeamId)`, so the database keeps a Team in its own League. A Team's Rating is the average of its Players' Ratings, worked out on read and shown to Managers only. A Player sees their partner on their Leagues page (`partnerName`). In mixed doubles the pairing form, and a pair's request, warn about two Players of the same gender, but allow it. After the start (#7), a Team on the ladder can't be unpaired and its Players can't be removed (409 `on-the-ladder`); Teams off the ladder still can. The `Teams` migration gave each existing singles participant a Team of one.
- **Starting a League** (`Features/Leagues/StartLeague.cs`, #7, ADR-0013, ADR-0030, ADR-0031) — a Manager opens Manage → League → Start the league (`/manage/leagues/{id}/start`).
  - **Division size.** A Divisional League of Teams has `divisionSize`, Teams per Division: 4 by default, from 2 to 8, set on the setup form ("Teams per Division"). Knockout and Foursomes have none; the API refuses one for them. List and League responses carry it, and `describeStructure` shows "Divisions of 4".
  - **The proposal.** `GET /leagues/{leagueId}/start` returns:
    - the proposed ladder: Teams by average Rating, then their earliest Player's join time, then Team id. Every Rating is 1 and not shown (ADR-0007), so in practice it is join order;
    - the League's `divisionSize`, and the proposed `divisions`: sizes, top first, from `Ladder.ProposeDivisions`. That makes as many Divisions as the count rounds to, none under 2, as even as possible, with the bigger ones at the bottom;
    - the doubles Players without a partner (removed by the start), the waiting Join Requests, which stay as reserves, and Stage 1's dates (`StageDates.First`: from the League's start date for one Stage length, capped at its end date).
  - **The Start screen** (`components/league-start-form.tsx`).
    - It shows each Division with its Teams and Games.
    - Up and down buttons reorder Teams, across a Division's line too.
    - Arrows on the line between two Divisions (▲ ▼, "Move line") move it a Team up or down, never leaving a Division under 2.
    - It can make more or fewer Divisions, each re-split evenly.
    - Teams can be left out, which re-splits the same number of Divisions, and are listed apart to put back.
    - There is no Bye.
  - **Confirming.** `POST /leagues/{leagueId}/start` sends `ladder` (top first), `divisions` (sizes, each at least 2, adding up to the ladder), `leftOut` and `removed`, as the screen showed them.
    - Under the League's lock it refuses a League that no longer matches (409 `league-changed`), a second start (`already-started`) and Knockout (`knockout-not-yet`, #12). A Foursomes ladder (#14) must be Divisions of exactly 4, or it's a 400 under `divisions`.
    - Otherwise it removes the unpaired Players (`LeagueEntry.RemoveAsync`, as Remove does) and opens Stage 1.
    - It writes the ladder's places with their Division (`LadderPlaces`), and makes a Game for every pair in each Division (`Ladder.RoundRobin`; `Games` and `GameSides`, with the higher place as Side 1).
  - **Foursomes** (#14, ADR-0036). Each participant is a Team of one, made when they join (`LeagueTypeTeams.HasTeamsOfOne`); `TeamSize` stays 0, so nobody is paired and there is no Division size or Standings mode. The start proposes as many Divisions of 4 as fit (`Ladder.ProposeFoursomes`). Each Division's 3 Games are `Ladder.FoursomesRotation` (1+2 v 3+4, 1+3 v 2+4, 1+4 v 2+3), so a Side has two `GameSides` rows, keyed by Game and Team; `LadderGame` and `GameSideSummary` carry the partner's Team id. `Standings.RankFoursomes` ranks by games banked (`gamesFor`), with no head-to-head: Players level on games share a rank. Where that decides a move, the Players say who goes once every Game has a score (below); until then, or if they don't, the Manager orders it at the close. A Game not played puts the whole Division in one tie, the Manager's alone. The close moves Players as any ladder; nobody joins a running Foursomes ladder (owner, 2026-11-27: a Player leaving for good is replaced in their place, #21; one missing a Game has a Substitute, #11), and a mid-Stage move is a 409 `foursomes-fixed`. On the web (#14 part 2), the start screen keeps Divisions at exactly 4, with no line to move or count to change, lists the Players below the last full Division with how many to leave out or add, and confirms only a multiple of 4. The ladder's table shows each Player's Games and games banked (`StandingsTable`'s `foursomes`), and says when a Game not played leaves the moves to the Manager. Every Game is labelled by `gameLabel` (`lib/league.ts`): "Ann & Bob v Cat & Dan", a Player's own pair first, them first. The close screen's record is the games banked. The mock's Thursday Foursomes is one Division of 4, Alex's. **Ties the Players settle** (#14 part 3, ADR-0036): once every Game in a Foursomes Division has a score and none was not played, each place that moves with Players level on games is a `LadderPlayersTie` in the Division's `playersTies` (`Standings.TiedAt`), with the Players' `mark` if it is for that very group (`TieMarks`: one row per Stage, Division and place, holding the group it was made for). `Standings.OrderByMarks`, `MoveOf` and `OpenTies` apply the marks: the marked Player first or last within the shared rank, moving, and the tie no longer awaiting the Manager or holding `job auto-roll`. `PUT /leagues/{leagueId}/tie-marks` takes a Player the User holds, in that Division (403 `not-in-division`), under the League's entry and results locks; 409 `no-tie-to-mark` when nothing there is the Players' to settle. The web asks with `TieMarkForm`, on the Game page after a score lands and on the ladder; others read it in words, and the close screen keeps the marked order, says "the players say up/down" and lets the Manager reorder it.
  - **Reading it.** Each place stores its Division.
    - `GET /leagues/{id}` gains `stage`, and each Team's `position` and `division`.
    - Club Leagues gain `stage`.
    - A Player's Leagues gain `stage` and their `place`: their Division, and the other Teams in it (`opponents`, by name), whom they play once each. `place` is null when they aren't on the ladder.
  - **The web.**
    - The Manager's page shows each participant's Division or "Not on the ladder", and no Remove or Unpair for those on it.
    - The Player's League card lists who they play and by when.
    - The Player's League card and the Manager's League page open the ladder.
  - **The ladder** (`GET /leagues/{leagueId}/ladder`, page `/leagues/{id}`, wireframe P5).
    - It shows the current Stage's Divisions from the top, each with its Teams and every Game between them (`games`: Side 1 and Side 2's Team, in ladder order). There is no Bye.
    - Only the League's Players see it, whether on the ladder or off it, and Managers. Anyone else gets a 404 (ADR-0017).
    - Before the start it is empty, with no Stage.
    - The page marks the Acting Player's Division, says whom they play by the deadline and bolds their Games. A Player in the League but off the ladder is told so. An Acting Player not in the League at all is told that instead, with a link to their own Leagues: the API admits a login with any of its Players in the League, so a parent may switch to a child who isn't. The response's `yourPlayerIds` says which of the login's Players are in the League, by the same rule that admits them, so the page doesn't ask another endpoint.
    - Each Game carries its `score` once entered (winner, Retirement, Sets), shown as a line and a result badge, and links to its Match screen.
    - Each Division carries its `standings` (#10), computed on every read from its Games' Scores by `Domain/Standings.cs` (pure, unit-tested): rank, played, won, lost, games for and against, `tied`, and `move` (up, down, stays) if the Stage closed now, none while a tie leaves it open or nothing has a Score. The page shows them as a table in place of the Teams list. The mock serves fixed standings (#234): it ranks nothing.
    - **Standings modes** (#214, ADR-0035). A Divisional League of Teams has a `standingsMode`, set at creation (the setup form's "Standings") and fixed: `Standard` (the default, and every League before the `StandingsMode` migration) ranks by wins, `BonusPoints` by points (a win, a game played, and one more for playing every Game in the Division), each then by games difference and head-to-head. Knockout and Foursomes have none; the API refuses one for them. List and League responses carry it, and `describeStructure` adds "Bonus points". `Standings.Rank` takes the mode from `StageLadder.BuildAsync`, so the ladder, the close screen, the close and `job auto-roll` rank alike. In Bonus points each standing has `points` (null otherwise): the ladder adds a Pts column and the close screen puts the points first in each Team's record. The mock's Summer Ladder is Bonus points.
- **Scores** (`Features/Games/`, #38, ADR-0008 Phasing) — a League Game's Match screen (`GET /games/{gameId}`, page `/games/{id}`, wireframe P3) shows both Sides and the Score set by set once entered, with who entered it; it is seen by whoever can see the League's ladder, and anyone else gets a 404. A Player who played the Game enters the Score (`POST /games/{gameId}/score`, page `/games/{id}/score`, wireframe P4 layout A) as the Acting Player: the Date played, from the Stage's start to today in the Club's time zone, and the Sets, or a Retirement with its declared winner.
  - **Rules.** `Domain/ScoreRules.cs` checks the Sets against the League's Score format and finds the winner; it is pure and unit-tested. A Set won on a tiebreak is recorded 6–5 (9–8) with both Sides' points, and a Match Tiebreak's games are its points (`ScoreFormat.IsMatchTiebreak`). A refusal is a 400 under its wire name (`sets`, `sets[1]`, `playedOn`), as the validation filter's are (ADR-0017). `web/src/lib/score.ts` mirrors the rules message for message, for the form's hints.
  - **Refusals.** Another User's Player, or a Game the User can't see, is a 404; their Player in the League but not in the Game is a 403 `not-in-game` (a Manager changes a Score only by overriding it, below); a Game with a Score is a 409 `already-scored`.
  - **Storage.** `Scores` is keyed by its Game, so a Game has one even when two Players enter it at once: the second insert's unique violation is the 409. The Sets are one `jsonb` column (an EF Core 10 complex collection, `ToJson`), and the winning Side is stored, so Standings (#10) needn't recompute it. Every change is a row in `ScoreChanges`: its kind (entered, corrected, overridden), the User who made it and the Player they acted as (none for an override), when, and the value before and after, as `jsonb`.
  - **Who plays** (#11). One rule decides who is in a Game: `Domain/GameLineup.cs`, read with `Features/Games/GameLineups.cs` (one Game, or many in three queries). Its `Regulars` are the Teams' members ("on the Team"); `Plays` is who plays: once the Game has a Score, the record below; before that, the regulars with each one replaced by their Substitute, who takes their Side and Team place and carries `SubForPlayerId`. Handlers ask it, never `Team.Members`. Substitutes are rows in `GameSubstitutes` (Game, regular replaced, Substitute, who named them and when): keyed by Game and regular, unique by Game and Substitute, kept in the Game's League by a composite key, and deleted with the Game by the database (a Manager's move deletes unscored Games in SQL). **The record:** `SubmitScore` and `RecordScore`, the only writers of a new Score, also write `GamesPlayed` from the lineup in the same transaction, under the results lock: one row per Player with their Side, the Team whose place they took, and whom they stood in for. A Score is never deleted, so the record stays, and a later change to a Team (#21) or to `GameSubstitutes` doesn't rewrite a Game already played. The migration that added them recorded every Game already scored from its Teams' members (there were no Substitutes before), which `SubstitutesMigrationTests` checks on a database of its own (`MigrationDatabase`). Standings, the ladder and Relegation stay with the Teams on `GameSides`, so a Substitute's result counts to the Team they stood in for, and in Foursomes to the Player they replaced. Deleting an account clears who named a Substitute, and takes their Players off any Game not yet played that they were to stand in, so its regular plays again (`AccountDeletion`).
  - **Withdrawal** (#21 part 1, `Features/Leagues/`). A Player on a running ladder asks to withdraw their Team (`POST /leagues/{leagueId}/withdrawals`, a Player the User holds; 409 `not-on-the-ladder`, `already-withdrawn`, `already-asked`) and takes it back while it waits (`DELETE …/players/{playerId}/withdrawal`). `WithdrawalRequests` holds one waiting per Team (a partial unique index). The League's Manager accepts or declines (`PUT …/withdrawals/{requestId}`) or withdraws a Team directly (`PUT …/teams/{teamId}/withdrawal`, recorded as an accepted request nobody asked for), under the entry and results locks. Accepting sets `Team.WithdrawnAt`: the Team stays whole and in place, its unscored Games stay on the to-do, and `Standings.Rank` leaves a Game not played against it out of its opponents' Games, so the bonus point isn't lost. The League's page lists the waiting requests (`withdrawalRequests`) and marks the Team (`withdrawn`); the ladder marks the competitor; a Player's Leagues carry the request that matters (`withdrawal`: waiting, else accepted, else the latest declined). **At the close (#21 part 2):** who moves is worked out with Withdrawn Teams still in place (`Relegation.Next`), so their leaving moves nobody else; then each one's landing place goes to its replacement, if the Manager named one (`replacements` on `POST …/close`: a Team off the ladder, complete and not withdrawn, from the close screen's `replaceable`), or is left out. Foursomes needs a replacement for each, and no Division may fall under 2: otherwise a 400 under `replacements`. `job auto-roll` closes the same way without replacements, so it holds a Foursomes League or a Division that would be too small. Closing the last Stage ends the League as before, and drops any request still waiting, as if taken back. Deleting the deciding Manager's account keeps the decision. **The screens (#21 part 3):** on Leagues, a Player's card on a running ladder has Ask to leave behind a sheet that says what follows (`components/league-withdrawal.tsx`), then the waiting request with Take back, a Manager's no above Ask to leave again, or, once withdrawn, that the Team has left in place of its Division; once the League has ended (`ended` on a Player's Leagues, as the ladder says it) it offers nothing. The League's Manager page lists waiting requests in Asking to leave (`components/withdrawal-requests.tsx`): Accept behind a sheet with the same consequences as Withdraw, which each ladder row of an open Stage has, and Decline, which changes nothing; a refusal comes back as `?error=withdrawal-decided` or `withdrawal-off-ladder`. The Players list marks a Withdrawn Team. The ladder's Standings mark it beside its name until the close, and the Match screen of its Games says who left (each side of `GET /games/{gameId}` carries `withdrawn`, and so does each Player: in Foursomes only the one who left, not their partner for the Game), with no way to arrange them; a score from before can still go in. The close screen (part 3b) has Places left by withdrawn Teams: for each, who takes its place, from `replaceable` (nobody by default, so the Division is one smaller; in Foursomes a Player must be picked), with the Division the place goes to; a Team taking a place can't also be ticked to join, nor take two, and its row reads replaced. They go as `replacements`. The screen checks first what the API would refuse: a Division that would fall under 2 next Stage, counting joiners and leaving out withdrawn Teams nobody replaces, or in Foursomes fewer Players waiting than places. It says so (to add a Team or Player to the League first when nobody is waiting) and holds the close button.
  - **Arranging a Game** (#9 part 1; owner, 2026-11-27). A Player says which days they're free in their League's current Stage, and from #276 at what times (`GET`/`PUT /leagues/{leagueId}/players/{playerId}/availability`, a Player the User holds, in the League; `AvailableDays`, one row per Stage, Player and day they set themselves, replaced on each save, inside the Stage or a 400 under `days`; a Stage held up past its deadline takes days for the next week from today, never past the League's end (`StageDates.LastDayToPick`; owner, 2026-11-29), and the response's `lastDay` says which). Nobody else reads a Player's whole list. A Game's own Players get its `availability`, which shows each of them where the others' days overlap with theirs on `GET /games/{gameId}`, the days from today on (to the Stage's end, or for the next week once it's held past its deadline) that every Player on both Sides is free, with the time they all share (`shared`), and who hasn't picked a day yet (`notGiven`), while its Stage is open. A Player in the Game sets the agreed Date and an optional Court note (`PUT /games/{gameId}/date`, under the results lock; 403 `not-in-game`, 409 for a scored, not played or closed Game, a Date before the Stage or after the League a 400 under `date`, the Court up to 50 characters). The last change stands, and the Game, the ladder's `LadderGame` and Home's `PlayerGame` carry `date`, `startTime` and `court`, with `dateSetBy` on the Game. A Manager sets neither (ADR-0006). **Times of day** (#276; owner, 2026-11-29): a day is free only if the Player picked it (`AvailableDays`), and a picked day is at its default time, any time, or its own window (`DayTimes`: `AnyTime`, or `From`–`To` in Postgres `time`, checked by the database too).
    - **Default times** (`GET`/`PUT /players/{playerId}/default-times`, the holder's alone): one row in `DefaultTimes` per weekday with a window, replaced on each save under a lock of the Player's own (class 1160006). A weekday with none is any time. They set the time of a day picked at its default, in every League, and never make a day free.
    - **`GET .../availability`** returns the picked days with their setting and the time that counts (`days`: `times`, `from`, `to`), and `today` in the Club's zone. The Game's `shared` gives each day's overlap; windows that only touch aren't shared, and `notGiven` names Players who picked no day. One pure function (`Domain/FreeTime.cs`) decides both.
    - **`PUT /games/{gameId}/date`** requires a `startTime` with the Date (a time without one is a 400). A Game arranged before has none until it's arranged again.
    - The privacy notice lists the days with their times, the default times, and the agreed Date with its start time.

    **On the web (#9 part 2, #276 part 2; owner, 2026-11-29, prototype B):**
    - **"Your availability"** (`/leagues/{id}/availability`, linked from Home and each Game) leads with a line summing up the Player's default times ("Mon–Fri 18:00–22:00 · Sat–Sun any time"), with "Change".
    - **`AvailabilityForm`**, a client component, is a month calendar of tick boxes showing only the days that can be picked, from today (or the Stage's first day) to `lastDay`, each under its weekday. Below it, "Your days" lists every ticked day with its time and "usual" or "changed"; "Change" opens its choice. One save (`saveAvailability`) sends every ticked day with its choice. A day unticked is dropped, whatever its row said, and a row folded away keeps its fields in the form. A window without both times, or ending before it starts, saves nothing (`?saved=invalid`). Without script, every row is open and a new tick saves at its default.
    - **"Your usual week"** (`/profiles/{playerId}/default-times`, the Player's default times, linked from each Player on Profiles and from the summary; `?league=` brings the Player back to its days) is `DefaultTimesForm`: seven weekdays, each "Any time" or "From – to", one save (`saveDefaultTimes`).
    - **Each choice is a `TimesChoice`:** radios styled as a segmented control, with From and To boxes in two columns that fit 320px. They show without script and, once it runs, only for "From – to". They're never `required`, since a folded row would then block the save with no message.

    A Game's own Players get a "When to play" card while it has no score (`GameArrangement`):
    - the agreed Date, start time and Court, with who set them;
    - the days that suit everyone with their shared time ("Tue 24 Nov, 18:30–22:00", "Fri 27 Nov, any time"), or who hasn't said;
    - a form for the Date and start time, starting on the first shared day and its window's start, and the Court. A Date without a time is refused (`?refused=arrange-time`).

    Everyone else reads "Agreed for Sat 12 Dec, 18:30 · 6 - astro" on the Game, the ladder and Home (`describeArrangement`; no time for a Game arranged before). Times show as `HH:mm` (`lib/times.ts`). Entering the score starts "Date played" at the agreed Date once it has come. **"Add to calendar"** (#9 part 3) is a route handler, `GET /games/{id}/calendar` (`app/(app)/games/[gameId]/calendar/route.ts`). For the Game's own Players and only once a Date is agreed (404 otherwise, uncached), it returns a calendar file (`lib/calendar.ts`, RFC 5545): one all-day event on the Date, so no time zone enters it, named for the Sides, with the Court as its location. The mock gives Alex default times and November's picked days, written out, in Summer Ladder (`GET /players/{id}/default-times` too), and Chris v Alex an agreed Date and start time with two shared days.
  - **Corrections and overrides** (#38 part 2, ADR-0018). A Player who played the Game corrects its Score while the Stage is open (`PUT /games/{gameId}/score`); a Manager overrides it, open or closed (`PUT /games/{gameId}/score/override`, the `LeagueManager` policy in the routing table). A Manager who plays in the Game corrects it as their Player while the Stage is open. Both send the `version` they started from: the Score's Postgres `xmin` (`IsRowVersion`, no column), and the UPDATE is conditioned on it, so an edit made from an older version is a 409 `score-changed` and nothing changes; the web app reopens the form with the Score as it is now. An edit that says what the Score already does changes and records nothing. Correcting or overriding a Game with no Score is a 409 `not-scored`: a Manager records one instead (`POST /games/{gameId}/score/record`, below).
  - **Settling** (#10 part 2). A Manager settles a Game nobody scored: records its Score (`POST /games/{gameId}/score/record`, the `LeagueManager` policy), which names no Player (`Scores.SubmittedById` empty, `SubmittedByUserId` the Manager; history kind `Recorded`), or marks it not played (`PUT /games/{gameId}/not-played`, `Games.VoidedAt`), which counts for nothing and takes no Score (409 `not-played`). Marking is undone with `DELETE` while the Stage is open. Every write to a Game's Score or played state takes the League's results lock (`GameScores.LockResultsAsync`, advisory class 1160005) and reads the Game after it, so closing the Stage (part 3) can serialise with them.
  - **What holds up the close.** The ladder carries `awaiting`: the Games with no Score that aren't marked not played, and the ties that decide who moves (`Standings.OpenTies`: first place below the top Division, last above the bottom; a Division where nothing was played is a tie of all its Teams). `heldUp` is the current Stage past its deadline and still open (`StageDates.DeadlinePassed`, ADR-0016). The ladder shows a "held up" banner naming what waits, for Players and Managers alike; the Manager's League page has a "To do" card with the same list (`components/games-to-settle.tsx`, also on the Close page: each Game's row opens its Match screen), and Home a banner above its cards (below).
  - **Closing a Stage** (#10 part 3; `GET`/`POST /leagues/{leagueId}/close`, page `/manage/leagues/{id}/close`, wireframe M6). The screen shows each Division in Standings order (`StageLadder.BuildAsync`, shared with the ladder), the ties that decide who moves with ▲ ▼ to order them, where each Team goes (`relegate` in `lib/league.ts`, the API's `Domain/Relegation.cs`), or "leaves" for a Withdrawn one (#21), the Teams waiting off the ladder to tick, and the next Stage's dates (`StageDates.Next`: from the day after this one ends, one Stage length, inside the League; the Manager can move them). Confirming sends every Division's final order. The close takes the League's entry lock and its results lock, refuses a Game with no Score (409 `stage-queue-not-empty`, ADR-0017), an order the Standings no longer give (409 `standings-changed`: a Score changed since the screen loaded), a Team no longer waiting, or a replacement who is gone or also ticked as joining (409 `league-changed`), or replacements that don't fit (400 under `replacements`: one that isn't for a Withdrawn Team, a Team named twice, a Foursomes Player left unreplaced, a Division left under 2); then it sets `ClosedAt`, and opens the next Stage with the moved ladder (each Division's first up to the bottom of the one above, its last down to the top of the one below, joiners at the bottom; every Division keeps its size, less a Withdrawn Team that leaves with no replacement, #21) and a Game for every pair in each Division (`StageLadder.Place`, shared with the start). Closing the League's last Stage (no day left for another) ends it: nobody moves, and the ladder says `ended`.
  - **A Manager's move** (#10 part 5; `POST /leagues/{leagueId}/moves`, the Manager's League page). A Team on the current ladder moves to another Division mid-Stage, by its own path (`Features/Leagues/MoveTeam.cs`), not the close's Relegation: it starts at the bottom of its new Division with a Game against each Team there (Side 2), its Games in the Division it leaves are dropped, and every place is renumbered, since a Division is a run of consecutive places (ADR-0030). It is refused for a Team with a Score this Stage (409 `team-has-results`: results stay where they were played, and the Teams left behind are ranked alike), out of a Division of two (409 `division-too-small`), for a Team off the ladder (409 `not-on-the-ladder`), into a Division the ladder hasn't got or the one it's in (400), and once the League has ended (409 `stage-closed`). It takes the entry and results locks, as the close does, and a close screen loaded before it is refused (`standings-changed`).
  - **A closed Stage** (`Stages.ClosedAt`, set when #10 closes it) locks its Players out: entering or correcting is a 409 `stage-closed`, and the Match screen shows the lock. Only an override changes a Score then. The lock follows the closed state, never the end date (ADR-0016).
  - **The history** comes with the Game (`history`, the latest first), with the Club's `timeZone` to show its times in. An override is named by the Manager's own first Player, "(manager)", or "A manager" if they hold none. The Match screen shows it as a timeline (`components/score-history.tsx`).
  - **Home** (#42, wireframe P2; `GET /players/{playerId}/games`, the holder's only, `Features/Leagues/GetPlayerGames.cs`). For the Acting Player, each League they're in, at a Club they're an active member of, whose latest Stage is open, the soonest deadline first: their Division (none when they're off the ladder), their Games this Stage with partner, opponents, Score (shown from their side) and not-played mark, the deadline, and whether the Stage is held up and on what (the ladder's `awaiting` counts, from `StageLadder.BuildAsync`). The page counts the Scores still owed; a card owing one has an amber edge and a primary button (one Game: its score entry; more: the first's Match screen), and each Game opens its Match screen. A held-up Stage is a banner above every card, counting what waits and linking to the ladder, which names it. An ended League, or one not yet started, isn't listed.
  - **The Club's calendar.** `Clubs.TimeZone` (IANA, `Europe/London` for every Club until one can set its own) and `ClubCalendar.Today` say what day it is where the Club is (ADR-0016). The `-extra` runtime image carries the time zone data.
- **Roles** (ADR-0022, ADR-0034) — **Admin** is `User.Roles` (the flag `Admin`) plus `Auth:AdminEmails`, a comma-separated list of addresses that are Admins while listed (in production the `ADMIN_EMAILS` GitHub secret, via Terraform's `admin_emails`). The session scheme turns it into a role claim on every request, so a change takes effect at once. **Club manager** is a row in `ClubRoles` (Club, User, kind), one per Club and User, that an Admin grants (`PUT`/`DELETE /clubs/{clubId}/managers/{userId}`) for one Club or several; its other kind, **League manager** (#220), creates Leagues there. **An assignment** (`LeagueManagers`: a League, a User) is someone who runs one League. A Club's managers and Admins grant both (`PUT`/`DELETE /clubs/{clubId}/league-managers/{userId}` and `/leagues/{leagueId}/managers/{userId}`), to anyone with a Player in the Club, else a 409 `no-player-in-club`. An Admin manages every Club. Role checks are named policies in each routing table (`Authentication/Policies.cs`): `Admin`, and one per kind of thing a manager runs, about the Club, League, Game or Player the route names. `Access/ManagerAuthorizationHandler` takes the id from the route and asks `Access/ManagerAccess`, the one rule for what a User may do as a manager, read from the database on every call; the four handlers whose routes are for a League's Players *and* managers (`GetLeagueLadder`, `GetGame`, `SubmitScore`, `CorrectScore`) ask it themselves. A refusal is a 403 to whoever can see the thing and a 404 to anyone else, by `Access/HidingAuthorizationResultHandler` (ADR-0017). `ManagerAccessTests` lists every operation with who may call it, and checks each kind of caller against it. `GET /auth/me` returns `admin`, `manages` (whether they manage anything: a Club, or a League) and `managesClub` (whether they can let people into a Club), which the web shell reads; `GET /clubs` says of each what the caller may do there (`canManage`, `canCreateLeagues`), and the League, the ladder and a Game whether they may manage it (`canManage`, `canAssignManagers`); the pages ask those and never work out rights. The ladder and a Game also name who runs the League (`managers`, the manager's Player in the Club or null; `Access/LeagueManagerList`), and a League's own page gives their emails only to a manager of its Club. `GET /leagues/{leagueId}/addable-players` is the members a League's manager could add, by name. **On the web (#220):** Manage shows a Club's managers the Club as before, with its roles and a "Make league manager" sheet per login, and a League manager the Leagues they run and "New league" if they may create one; a League's Manager page has a Managers card, where its Club's managers give the League to a member and take it back; the ladder and a Game say "Run by …" (`describeManagers`, names only), and the ladder links whoever runs the League to its Manager page. Only entries containing `@` count as addresses, so Terraform's placeholder for an empty list (`none`) names no Admin and the last granted Admin stays protected (#109). The role in a role route's path is `Admin`, the only one (any case): a Club's manager has its own route.
- **Admin** — the Admin page creates and renames Clubs (`POST /clubs`, `PUT /clubs/{clubId}`) and lists Users with their Players, their roles in Clubs (a manager or a League manager) and whether they're an Admin (`GET /users`), making them managers of a Club (`PUT`/`DELETE /clubs/{clubId}/managers/{userId}`, one line per Club in the Roles sheet) or Admins (`PUT`/`DELETE /users/{userId}/roles/Admin`). Granting a role takes the roles lock, which deleting a User takes first, so the two can't cross. Removing Admin answers 409 for an Admin by configuration and for the last Admin when none is configured (`Roles/AdminRoleRules.cs`); the page disables those controls and says why. The Users list is the first paged list (#134): `GET /users?q=&clubId=&offset=&limit=` returns 50 by default (100 at most), newest first, with a whole-email match first. `clubId` (#245) limits it to the Club's Users: with a Player there or asking, a role there, or a League of its they run (an unknown one matches nobody). `q` matches part of an email or of a Player's name, any case, as text (Npgsql `ILike` with an escape character, so `%` and `_` match themselves). Out-of-range paging or a control character in `q` answers 400. "Last Admin" is still worked out across every User, not just the page. The page's "Find a user" box is a `next/form` GET form, with a Club select once there are two Clubs, so a search is a URL, and Previous and Next keep it, as a refused role change does. Every list's `page` block carries `offset` and `limit` (`null` when the list isn't paged; ADR-0012). No Club is seeded: a fresh deployment has none until an Admin creates one. **Deleting a User** (#116, ADR-0024; `DELETE /users/{userId}`, `Accounts/AccountDeletion.cs`, the one path the retention job (#117) uses too): their Players become Former players ("Former player", Gender and Level cleared, `Players.UserId` null) and keep their ladder places, Teams, Games and Scores, so Standings don't change. They leave their Clubs, and their join requests go, along with waiting ones that name them as partner. `Scores.SubmittedByUserId`, `ScoreChanges.ByUserId` and `Games.VoidedByUserId` are cleared, so a Manager's override then reads "A manager"; `GetGame` never matches a null User to a Former player. Their sessions, external logins, sign-in links and invites go, then the User, and the email can sign up again as a new, empty account. Refused with 409: the Admin's own account (`own-account`), an Admin by configuration (`admin-by-setting`) and the last Admin (`last-admin`). It takes its locks in one order: roles (1160003), then the email's sign-in address (1160004), then its admission (1160001), then for each League it touches, by id, the entry (1160002) and results (1160005) locks. Each lock helper has a `Take…` form that locks inside an open transaction for this. So that nothing slips a Former player into a Club or League while it's being deleted, asking to join a Club checks the Player is the caller's once it holds the email's admission lock, asking to join a League takes the asker's and the partner's admission locks (in email order) before the League's, and a Manager adding a Player to a League takes that Player's admission lock before the League's. A Former player still on a running ladder gets Games in later Stages, which the Manager marks not played until Withdrawal (#21) exists. The Users list puts each User on one line: role badges, a roles Sheet (an icon), and a trash icon with its own confirmation, offered for neither yourself, an Admin by configuration nor the last Admin.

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
- **Sign-in links** go to its log (`[mock-api] Sign-in link: …`), as the real API's `Log` email provider writes them.
- **Mock auth** accepts any magic-link token and keeps it base64url-encoded in the session token. When the token is an email address, the session is that User's. `mock-api/fixture.ts` is the whole world (#234): two Clubs (Riverside, with someone in every state, and an empty Hillside), six Leagues (not started, started and closed, under way, held up by a tie, and doubles ones), their ladders, Games and scores, and the people who see them: a Club's manager and an Admin (`snapshot-manager@`, `snapshot-admin@example.com`), a member with a child on the same login (`alex.morgan@`), a League manager who plays too (`jo.bennett@`), someone waiting to join (`priya.shah@`), a Player in no Club (`olly.outside@`) and a first sign-in (`nell.newcomer@`). The handlers answer as the API would for each: their Players, their Leagues and Games, what their roles let them see (403 or 404 otherwise). Riverside's join link is on and Hillside's off. The day is fixed (`FIXTURE_TODAY`).
- **Privacy notice** (#51, ADR-0024) — `src/app/privacy/page.tsx`, public, linked from the login page, the foot of every app page and the sign-in email (the API builds its address from the sign-in link's origin). The controller and the data-request address come from `PRIVACY_CONTROLLER` (default Hits & Giggles) and `PRIVACY_CONTACT_EMAIL` (`src/lib/privacy.ts`), read per request. Compose sets `privacy@example.com` for the e2e builds; production's comes from the `PRIVACY_CONTACT_EMAIL` repository variable through Terraform (`privacy_contact_email`), which is required: the plan fails without it. Empty (only outside production), the notice says to ask the club's Admin.

## Contract pipeline

The API is the source of truth for the contract. Types flow one way, C# → TypeScript, and the generated client is **committed** so drift is detectable (the CI client-drift job).

```mermaid
flowchart LR
    CS["C# endpoints<br/>api/src/SocialTennis.Api"] --> DOC["OpenAPI document<br/>GET /openapi/v1.json<br/>(served unconditionally)"]
    DOC -->|"npm run api:generate<br/>(openapi-typescript, in-container)"| SCHEMA["web/src/lib/api/schema.d.ts<br/>(committed, reproducible)"]
    SCHEMA --> CLIENT["web/src/lib/api/client.ts<br/>createClient&lt;paths&gt; (openapi-fetch)"]
    CLIENT --> PAGES["server components / route handlers"]
    SCHEMA --> MOCKS["web/mock-api/handlers.ts<br/>openapi-msw (typed mock API)"]
    SCHEMA -.->|"regen + git diff --exit-code<br/>= drift check"| CI["CI: api.yml client-drift job"]
```

Regenerating with no API change produces no diff — verified property, and the basis of the drift check.

Statuses that come from middleware rather than a handler are put into the document by `OpenApi/AuthorizationResponseTransformer`: every operation without `AllowAnonymous()` metadata gets a 401 with a ProblemDetails body, every one whose route names a policy a 403, and every one whose manager policy can hide what it names a 404, read from the same metadata the authorization middleware uses, so the client's types can't disagree with the behaviour.

## Repository layout

```
/
├── CONTEXT.md                  domain glossary (ubiquitous language)
├── docs/
│   ├── adr/                    architecture decision records (0018 proposed)
│   ├── agents/                 agent workflow docs (issue tracker, triage, domain, endpoints)
│   ├── architecture.md         this file
│   ├── phase-1-score-collection.md  non-technical overview of Phase 1: screens, features, user flows
│   └── ui/                     how-to guides for members, League managers and Club managers (#251), and the Phase 1 clickable wireframes; static files, published to GitHub Pages
├── docker-compose.yml          base stack: postgres + api + web (+ api-tests, e2e, storybook profiles)
├── docker-compose.dev.yml      dev overlay: bind mounts, dotnet watch, next dev
├── infra/                      Terraform for the PoC hosting (ADR-0019): toolbox image, root config, modules/
├── scripts/
│   ├── setup-hosting.sh        one-time hosting setup wizard (accounts, state storage, the two deploy identities; `identities` and `tighten` for a setup from before #111)
│   ├── setup-domain.sh         the club's domain, between deploys: Azure verifies the email DNS, the web certificate is bound
│   ├── restore-drill.sh        the restore drill (#52): the latest dump into a new, empty Neon branch, checked and timed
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
│   └── hooks/                  lsp-restore.sh (SessionStart); worktree-create.sh, worktree-remove.sh (#185)
├── .vscode/extensions.json     extensions VS Code recommends for editing on the host (no C#: no SDK there)
├── api/
│   ├── SocialTennis.slnx       .NET 10 solution (new XML format)
│   ├── Dockerfile              multi-stage: sdk:10.0 build → aspnet:10.0-noble-chiseled-extra runtime (non-root, no shell)
│   ├── dotnet-tools.json       local tool manifest (dotnet-ef)
│   ├── src/SocialTennis.Api/
│   │   ├── Program.cs          minimal API: DI, deny-by-default auth, migrate-on-start, feature registration, OpenAPI, /health
│   │   ├── Domain/             entities (Club, User, ExternalLogin, tokens, ...)
│   │   ├── Data/               TennisDbContext
│   │   ├── Features/           vertical slices: handler per endpoint + routing table (ADR-0010)
│   │   │   ├── Auth/           magic-link request/redeem, per-address lock, current user, logout
│   │   │   │   └── Contracts/  one file per request/response record
│   │   │   ├── Clubs/          Clubs, their managers, membership, invites, Players a Manager adds
│   │   │   ├── Players/        the caller's own Players; Rating; leaving a Club
│   │   │   ├── Users/          Users and the Admin role
│   │   │   ├── Leagues/        League setup, Join Requests, participants, a Player's Leagues, starting, the ladder
│   │   │   └── Games/          a League Game, entering its Score (#38) and arranging it (#9)
│   │   │       └── Contracts/  one file per request/response record (each feature has one)
│   │   ├── Contracts/          cross-feature contracts — PageInfo (ADR-0012), SetScore (a Score's Set on the Match screen and the ladder)
│   │   ├── Validation/         FluentValidation filter + ValidatesBody<,>() (ADR-0011)
│   │   ├── Authentication/     session Bearer scheme, magic-link sender, options, token hashing, email rules, User rows, client address, request ceiling
│   │   ├── Membership/         ClubAdmission: who is in a Club without asking, and its per-email lock
│   │   ├── Roles/              AdminRoleRules: when Admin may be removed, and the role-change lock
│   │   ├── Accounts/           AccountDeletion: deleting a User, for the Admin endpoint and the retention job (#116, #117)
│   │   ├── Email/              IEmailSender seam, its providers (log, Azure Communication Services), options
│   │   ├── Access/             ManagerAccess, the rule for what a manager may do, and the policies that ask it; a refusal as 403 or 404 (#110); who runs a League (#220)
│   │   ├── OpenApi/            document transformers (401 on non-anonymous operations, 403 and 404 on those with a policy)
│   │   └── Migrations/         EF Core migrations
│   └── tests/
│       ├── SocialTennis.Api.IntegrationTests/   HTTP + real Postgres
│       └── SocialTennis.Api.UnitTests/          pure logic only, no DbContext
└── web/
    ├── Dockerfile              multi-stage: node:24-alpine build → standalone runtime as `node`; no build arguments
    ├── next.config.ts          output: "standalone"; static security headers
    ├── playwright.config.ts    E2E projects: mock (web-mock, the screens' snapshots) and real (web-e2e, everything else)
    ├── playwright.storybook.config.ts, storybook-tests/   Storybook's accessibility check (#232)
    ├── playwright.guide.config.ts, e2e/guide/   takes the how-to guides' screenshots, by hand (#251, docs/ui/README.md)
    ├── .storybook/             Storybook (#46): main.ts, preview.tsx (globals.css, Figtree, Geist Mono, Big Shoulders), modes.ts (light/dark at 360px, desktop at 1280px)
    ├── mock-api/               the mock API (ADR-0033): server.ts, handlers.ts (openapi-msw, reads only), fixture.ts (its fixed world, #234), its own Dockerfile
    ├── e2e/                    Playwright specs; support/ (login, axe, stack readiness, Chromatic's test with the nav in flow)
    └── src/
        ├── proxy.ts            route gate + CSP nonce and HSTS (Next 16 middleware successor)
        ├── app/
        │   ├── (app)/          signed-in shell: /, /leagues, /profiles, /join/[code] (a Club's join link), /manage (+ /manage/leagues/new, /manage/leagues/[leagueId]), /admin
        │   ├── login/          magic-link request
        │   ├── auth/verify/    magic-link landing page; its "Sign in" button redeems the token
        │   └── health/         route handler: 200 when web reaches the API (the deploy check)
        ├── components/
        │   ├── ui/             owned primitives (ADR-0014), each with a *.stories.tsx
        │   ├── shell/          bottom nav and Player switcher, with stories
        │   └── league-setup-form.tsx   the one client-state form: fields that depend on each other
        └── lib/
            ├── api/            generated schema.d.ts, client.ts, server.ts (session-aware)
            ├── viewer/         getViewer(): User, roles, Players, acting Player
            ├── actions.ts      server actions: every form's write, through the API
            ├── league.ts       League wording: Types, Score format and Stage length in words, calendar dates
            ├── join.ts         a Club join link's code: its shape, and its page's path
            ├── __mocks__/      Storybook's stand-ins: actions.ts replaces actions.ts in stories (#189)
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
2. **Sandbox**: `sbx create ... claude .` with all five kits, if no sandbox named `social-tennis` (or `--name`) exists. sbx builds the local kits' images itself, with the host's Buildx, so there is no template step. That needs a builder that exports OCI images, which the default `docker` driver can't with Docker's classic image store, so the script first creates a `docker-container` builder (`sbx-kit-builder`, once) and selects it with `BUILDX_BUILDER`, unless `BUILDX_BUILDER` or `SBX_KIT_BUILDER` is already set. Kits attach only at creation, so changing one needs `sbx rm` followed by a re-run; `--name` creates a second sandbox beside a working one.
3. **Remote Control setting**: `sbx settings set claude.remoteControl true` if it is not already on. This is a host-wide sbx setting, not a kit (ADR-0025): sbx keeps Remote Control's credentials on the host, and its proxy supplies them to sandboxes only while the setting is on. A failure only warns. `--no-remote-control` skips this step, the server and the flag in step 5.
4. **Detached, with a Remote Control server** (#179): `sbx run -d` starts the sandbox detached, so it keeps running with no session open (closing the terminal or logging out doesn't stop it). `claude update` runs in it (a failure only warns). Unless one is running, `sbx exec` starts `claude remote-control`, Claude Code's server mode, in a tmux session, `remote-control`. claude.ai/code and the app start sessions in the repo through it on demand. Started through `exec`, the server and its sessions have the sandbox's whole environment (the commit identity, the sentinels; ADR-0025). A loop restarts it every 30 s, for instance until `/login`. The server's first start in a new sandbox asks "Enable Remote Control? (y/n)", and it is not listed until that is answered. So for the first 2 minutes of each start, a watcher in the loop types `y` and then Enter when the pane's last line is exactly that question. Claude Code keeps the answer in the sandbox's `~/.claude.json`, so it is asked again only after `sbx rm`. After a sandbox stop, the next run of the script starts it again. `--install-service` (#180, Linux with systemd) does that at boot. It writes a systemd user unit, `sbx-<name>.service`, which is a oneshot running the script with `--no-attach`, plus `--no-remote-control` and `--debug` when given. With `RemainAfterExit=yes`, the sbx daemon it starts stays in the unit's cgroup. The unit sets `KillMode=process` (ADR-0025): a stop runs `ExecStop` (`sbx stop <name>`) and kills at most the script, if it is still running, so the daemon and every other sandbox keep running. It also turns on lingering, so the unit runs with no login.
5. **Attach** (unless `--no-attach`): `exec sbx run -- --remote-control`, so the session is reachable from claude.ai/code and the Claude mobile app as soon as it starts. It needs a claude.ai `/login` inside the sandbox, and no egress beyond `api.anthropic.com`.

The sandbox is sbx's built-in **`claude` agent**, a published v3 kit (`docker.io/sbx/claude`: Debian 13, Claude Code, git, gh, Docker), plus five **v3 mixin kits** (#175). Why v3: ADR-0005's amendment of 2026-11-17. Each kit is a descriptor (`<kit>.yaml`, Docker's [sandbox kit spec](https://github.com/docker/sandbox-kit-spec)) of capabilities: `network-policy@1` for egress, `credential@1` for a proxy-held secret, `lifecycle@1` for install hooks, `agent-context@1`/`@2` for instructions. Two kits also have image content (`<kit>.dockerfile`, multi-stage, ending `FROM scratch`), which sbx builds and layers over the agent's image. The wiring lives in the repo, and the only per-machine step is storing the secret values. sbx writes the kits' instructions into a section it manages in the sandbox's `~/.claude/CLAUDE.md`, outside the workspace, so the tracked `CLAUDE.md` is never modified. `docker buildx build -f .sbx/kits/<kit>/<kit>.yaml .sbx/kits/<kit>` checks a descriptor strictly with only Docker.

- **`toolchain` kit** carries what the claude kit lacks: the .NET 10 SDK copied from the same `dotnet/sdk` image and digest as `api/Dockerfile` (ICU from that image too, since the claude kit has none), Node 24 and `typescript-language-server` with TypeScript pinned to 5.x (ADR-0025), and `csharp-ls`, each linked into `/usr/local/bin`. Nothing relies on an `ENV` in the kit's image (ADR-0025): `/usr/local/bin` is on the claude kit's `PATH`, which the LSP plugins inherit from Claude Code, and .NET tools find the runtime through `/etc/dotnet/install_location`. An install hook adds the plugins `.claude/settings.json` enables (`csharp-lsp`, `typescript-lsp`, `frontend-design`, `code-review`, `code-simplifier`, `feature-dev`, `playwright`, `security-guidance`; the `context7` kit adds its own), because enabling a plugin in project settings installs nothing. `github.com` is allowed while hooks run (the marketplace is a git repository). A second hook, as root, installs Debian's `chromium` (`deb.debian.org` and `dhi.io`, the image's apt sources, are allowed while it runs). The `playwright` plugin starts `npx @playwright/mcp@latest` with arguments it fixes, so four args with `env:` set `PLAYWRIGHT_MCP_BROWSER=chromium`, `PLAYWRIGHT_MCP_EXECUTABLE_PATH=/usr/bin/chromium`, and headless and in-memory profiles (ADR-0025). Its snapshots go to `.playwright-mcp/` (gitignored). At runtime the kit allows `registry.npmjs.org` (that server, fetched on each start) and `pypi.org` with `files.pythonhosted.org` (`security-guidance` installs the Agent SDK into `~/.claude/security/agent-sdk-venv` on its first session). The e2e suite still runs in compose, on the Playwright image.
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
- **Language-server restores** (#121). A `SessionStart` hook (`.claude/hooks/lsp-restore.sh`) restores what the language servers read when it is missing or stale: `dotnet restore` synchronously (seconds; Claude's first reply waits for it), `npm ci --ignore-scripts --no-bin-links` in `web/` asynchronously (minutes on the bind mount; `--no-bin-links`: ADR-0025). Compose's .NET services set `SOCIAL_TENNIS_CONTAINER_BUILD=true`, which `api/Directory.Build.props` maps to `obj/container/` and `bin/container/`, so Docker builds and tests never overwrite the language server's `obj/`. These restores feed the language servers only; builds and tests stay in compose. Worktrees (#185) go in the main checkout's `.claude/worktrees/` (gitignored), also when made from a session in a worktree: a `WorktreeCreate` hook (`worktree-create.sh`) replaces Claude Code's own creation with the same thing (a branch from `origin/main`, the `worktree-<name>` branch an earlier one left, or a pull request's head for `claude --worktree "#<n>"`, which arrives as `pr-<n>`, fast-forwarding a branch kept from an earlier one; a worktree that already exists is reopened as it is), writes a unique `COMPOSE_PROJECT_NAME` (`social-tennis-wt-<name>-<checksum of the name>`) to the worktree's `.env` unless it has one so its containers and volumes are its own, restores the new checkout's dotnet packages before returning its path (as the main checkout's `SessionStart` hook does) and its npm packages in the background, so LSP works there. The hooks read their JSON with bash, not `jq` (ADR-0025); `lsp-restore.sh` takes the checkout as an optional second argument, resolved to an absolute path, and locks per checkout. `worktree-remove.sh` stops that compose project with the dev overlay too (`down -v`, only when the `.env` names it) and removes the worktree, keeping the branch; it exits non-zero while the directory is still there, so Claude Code reports the worktree as kept. Claude Code doesn't run it for a subagent's or workflow agent's worktree, which stays until it is removed by hand (CLAUDE.md).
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
    A -->|"sign-in emails"| M
    M -.->|"verified against"| C
```

- **Scale to zero.** After about five idle minutes both apps stop and Neon suspends its compute. The next request starts `web`, then `api` (which checks migrations), then the database. The first page load after idle has not been measured yet (#26).
- **web to api over https** (#111). `API_URL` is the api app's internal address (`ingress[0].fqdn`, `api.internal.<environment domain>`) with `https://`, and the api ingress sets `allow_insecure_connections = false`, so a plain-http request is redirected rather than served. The short name `http://api` that Container Apps also resolves is plain http, so web doesn't use it (ADR-0019, amendment of 2026-11-20).
- **Probes.** Azure probes the API on `/health`, which runs no checks, so probing never wakes the database. The startup probe allows two minutes for a cold start. `web` is probed on `/login`, which calls nothing. Web's own `/health` (`src/app/health/route.ts`) asks the API's `/health` and answers 200 or 503; anonymous visitors may open it. The deploy check uses it, not the probe, since it wakes the API.
- **Workload profile** (#150). The environment declares Azure's `Consumption` profile, and both apps and both jobs name it (`workload_profile_name`). Azure adds both whether or not Terraform declares them (ADR-0019, amendment of 2026-11-20).
- **Single replica.** Each app runs at most one replica (ADR-0019, amendment of 2026-11-20). `always_on = true` raises the minimum from 0 to 1. `long_cooldown = true` keeps an idle app for 30 minutes before it scales to zero, not Azure's default 5. Both are inputs of the deploy workflow, off by default, and hold only until the next deploy.
- **Database connection.** The API uses Neon's direct endpoint, not its pooler (ADR-0019). The migration lock is taken on the app's own database (`Database__MigrationLockDatabase`).
- **Addresses** (ADR-0021). The app is served at `https://<app_domain>`: a custom domain on `web` with an Azure-managed certificate, reached through a DNS-only A record (to the environment's static address) and an `asuid` ownership TXT record in Cloudflare. `PUBLIC_BASE_URL` and `Auth__VerifyUrlBase` are derived in Terraform: from `app_domain` once `app_domain_ready` is true, and from the environment's own domain before that or when `app_domain` is empty. Either way the address is https, so session cookies are `Secure`. The address Azure assigns keeps answering (Terraform output `default_url`). Getting there takes the same two deploys as email, with `scripts/setup-domain.sh` binding the certificate in between (ADR-0021).
- **Email** (ADR-0020). Sign-in emails go out through Azure Communication Services from `DoNotReply@<email_domain>`. The domain's DNS is in Cloudflare, where Terraform creates the ownership, SPF, DKIM and DMARC records. It takes two deploys (ADR-0020): the first (with `email_domain` set) creates the mail resources and DNS records; `scripts/setup-domain.sh` then has Azure verify them and sets `email_domain_verified`; the second links the domain and gives the API its `Email__*` settings, the connection string as a Container Apps secret. Until that second deploy, and whenever `email_domain` is empty, the API logs sign-in links instead (README, "Hosting").
- **Scheduled jobs** (#112, ADR-0019). Work on a timer is a Container Apps Job per job (`azurerm_container_app_job.scheduled` in `modules/compute`, cron in UTC). It starts the API image with `job <name>` (`dotnet SocialTennis.Api.dll job <name>`), which builds the API's services, runs that one job (`api/src/SocialTennis.Api/Jobs/`), and exits: 0 when it finished, 1 when it threw, 2 for an unknown name. It neither serves requests nor applies migrations, so a job that runs before the first start of a new API version can fail, and is retried once, then runs again the next day. Jobs are idempotent and read time from the injected clock (ADR-0016). There are three. `purge-tokens`, daily at 03:00 UTC, deletes used or expired sign-in links and expired or revoked sessions. `auto-roll` (#10), daily at 00:15 UTC (past midnight in London all year), closes every auto-rolling League's Stage that is past its deadline with nothing waiting on the Manager: its Standings decide the moves, and the next Stage opens on its default dates with no Team added. A Stage with a Game nobody scored, or a tie that decides who moves, stays held up for the Manager, and the tie check is made again under the close's locks. It closes through the same `StageClose.CloseAsync` as the Manager's close. `purge-inactive-accounts` (#117, ADR-0024), daily at 03:30 UTC, deletes the accounts whose last sign-in (`Users.LastSignedInAt`) is over 24 months ago, through `AccountDeletion`, as an Admin's delete does. It keeps anyone who has never signed in, and an Admin the deletion refuses; it checks the last sign-in again under the email's sign-in lock, so someone signing in as it runs stays. Locally: `docker compose run --rm api job <name>`.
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
| Toolbox image | `infra/Dockerfile`, `infra/compose.yml` | Terraform + Azure CLI in one image, so neither is installed on the host (ADR-0005) |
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
- **One mechanism.** A release is `terraform apply` with different images. **Rollback** is the same run with an earlier SHA.
- **Credentials.** Azure trusts a short-lived OIDC token, from two identities (#111, ADR-0028).
  - **Plan's,** `social-tennis-github-plan` (`vars.AZURE_PLAN_CLIENT_ID`), is trusted only from `production-plan` and can only read. It holds Reader, plus the custom role `social-tennis plan` on `social-tennis` for the secret reads azurerm makes, and Storage Blob Data Reader on the state container. It plans with `-lock=false`.
  - **Apply's,** `social-tennis-github` (`vars.AZURE_CLIENT_ID`), is trusted only from `production`. It holds Reader on the subscription, Contributor on `social-tennis` and Storage Blob Data Contributor on the state container.
  - **The resource group is created by the wizard,** and Terraform adopts it with an `import` block.
  - Both environments deploy from `main` only, and `production` needs a reviewer.

  No cloud key is stored in GitHub. The Neon API key (scoped to the one project, once `tighten` has run), the Cloudflare API token (DNS edit on the one zone), the alert email and the Admin addresses are secrets of the `production-plan` and `production` environments, never repository secrets (#104, #113). The setup wizards set them there and never write the two API credentials to `infra/.env`; a local plan or apply takes them from the shell (`infra/compose.yml`). The email domain, the app's domain, and whether each is ready are repository variables. The Terraform state account allows only Entra ID access (no shared keys), with blob versioning and 30-day soft delete.
- **Back up, then apply.** After approval, the database is dumped first (see "Backups" above), and a failed backup means nothing is deployed.
- **The plan is never uploaded**, so `apply` plans again.
- **Migrations** still run when the API starts.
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

## Testing seam

The default seam, per the spec's Testing Decisions (issue #1): integration tests drive the API **over its HTTP boundary against a real Postgres** — no mocked repositories, no in-memory provider. Anything touching the database is tested this way.

ADR-0010 adds one narrow exception rather than a second general seam. Because endpoint handlers and request validators are directly callable, pure logic **with no `DbContext`** may be unit-tested in `SocialTennis.Api.UnitTests`. That project references no test host, so the boundary is structural: if a test needs the database, it cannot live there. For validators the boundary is stronger still — ADR-0011's `new()` constraint means a validator cannot take a `DbContext` even in principle.

```mermaid
flowchart LR
    T["api-tests (compose profile)<br/>dotnet test in sdk:10.0"] -->|WebApplicationFactory&lt;Program&gt;| H["in-proc API host<br/>full Program.cs incl. migration"]
    H -->|Npgsql| DB[("postgres service<br/>database: tennis_test")]
    T -->|direct call, no host| U["UnitTests<br/>pure logic only"]
```

### Frontend: Playwright E2E (ADR-0014)

The frontend seam is end to end (ADR-0014). Domain rules stay tested at the API seam above; each feature ticket adds its screen's happy path here.

```mermaid
flowchart LR
    E["e2e (profile e2e)<br/>mcr.microsoft.com/playwright<br/>npx playwright test"] -->|"project: mock<br/>(screens)"| WM["web-mock<br/>the web image"] --> MA["mock-api<br/>fixed data"]
    E -->|"project: real"| WE["web-e2e<br/>the web image"]
    WE --> A2["api"] --> DB2[("postgres: tennis")]
    E -.->|"real logins: seed the<br/>magic-link token hash"| DB2
    E -->|"mock project:<br/>DOM archives"| AR[/"web/test-results/<br/>chromatic-archives"/]
    AR --> C["chromatic (profiles e2e, storybook)<br/>npx chromatic --playwright"] --> CH(["Chromatic<br/>visual review"])
```

- **Two projects** (#234). `real` runs every spec that does something, against `web-e2e` (the real API and Postgres). `mock` runs the specs that only look, `screens.spec.ts` and `manager-pages.spec.ts`, against `web-mock` (the mock API's fixed data): one test per screen and state, as the person who sees it, on a phone and some on a desktop. Both are the production image, built as `web` is, under their compose hostnames.
- **A British browser** (#275). Every Playwright config (e2e, Storybook's checks, the guides' pictures) sets `locale: "en-GB"` and `timezoneId: "Europe/London"`, and launches Chromium with `--lang=en-GB` (and `LANGUAGE=en_GB`): `locale` alone changes the page's language and its own dates, but a native date or time box follows the browser's language, and only the flag makes it read 05/03/2027 and 18:30. The pages say `lang="en-GB"`; text dates are formatted in en-GB whatever the browser ("5 Mar 2027", `lib/league.ts`). Chromatic renders snapshots in its own browsers, which can't be given a browser language (its `locale` mode is the same emulation), so date boxes there read MM/DD/YYYY.
- **Phone viewport.** 360×780, touch. The shell specs assert there's no horizontal scroll and that nav targets are at least 44px. **Desktop tests** (#225) run at 1280×800 with `isMobile: false` (`test.use` in a `describe`): `shell.spec.ts` checks the nav is a top bar in the header, with 44px targets and nothing wider than the screen, and again at 768px with five entries and two Players with a long name, and `manager-pages.spec.ts` snapshots the fixed world's Manage, a League's Manager page, its ladder and Admin at that width.
- **Accessibility.** `@axe-core/playwright` fails a test on any *serious* or *critical* WCAG 2.1 A/AA violation. Each page is checked in light mode as its spec passes through it. What keeps the token pairings at AA contrast, in both colour schemes, is the same check on every Storybook story (below).
- **Real-API login without an inbox.** The E2E stack runs the `Log` email provider, so no email is sent. The test submits the real login form, then replaces the newest unused `MagicLinkTokens.TokenHash` for that email with SHA-256 of a token it knows, opens `/auth/verify` with it and presses "Sign in". One test first fetches the link with a bare GET, as a mail scanner would, and checks it still signs in. Everything but delivery runs for real, and the app has no test-only endpoint; this one helper (`e2e/support/auth.ts`) knows one table name (ADR-0014). A persona with roles is then granted them through the Admin's API.
- **Readiness.** Compose holds the runner until `web-e2e` and `web-mock`, and through them `api` and `mock-api`, are healthy. `e2e/support/global-setup.ts` repeats the wait against each web's `/health`, which asks its API, and the API's `/health/ready`, for runs that bypass compose's ordering (`--no-deps`, or `E2E_*_URL` overrides).
- **Visual review (ADR-0015).** Specs import `test` from `e2e/support/chromatic.ts`, which wraps `@chromatic-com/playwright`'s: it archives each mock-project test's final page (plus explicit `takeSnapshot`s). On a page taller than the screen, below the `md` breakpoint, the nav is moved from the header to the end of the shell, in normal flow, just before each capture, so it doesn't cover content (#182); from `md` it is a top bar, captured where it is (#225). The `chromatic` compose service uploads them; Chromatic diffs against the accepted baselines and its "UI Tests: social-tennis" check gates the PR (with two projects linked, Chromatic names each check after its project). On `main` both uploads in CI pass `--auto-accept-changes main`, except for a Dependabot merge, whose build waits in Chromatic for review (before anything else is merged) since its PR had none: PRs are squash-merged, and Chromatic didn't carry a PR's accepted baselines to the squash commit, so `main` never had any. The flag isn't in the service's default command, so a local publish never accepts, and each push to `main` runs `web` in its own concurrency group, never cancelled or replaced, so every squash commit whose run passes gets its build. A failed run on `main` publishes nothing: re-run it (ADR-0015). Dependabot PRs aren't visually reviewed: they get no Chromatic token, so the `ui-tests-dependabot` job reports both projects' checks as passed, described as not run (#158), once the `storybook` job has passed (#232). The real project doesn't snapshot, and neither does dark mode: the stories below cover it. Every snapshot comes from the mock project's fixed data (#234): `screens.spec.ts` and `manager-pages.spec.ts`, each test signing in as one of the fixture's people.

### Component stories: Storybook (#46)

```mermaid
flowchart LR
    SB["storybook (profile storybook)<br/>own node_modules volume<br/>npm run build-storybook"] --> ST[/"web/storybook-static"/]
    ST --> AX["storybook<br/>npm run test-storybook<br/>axe on every story, light + dark"]
    ST --> C2["chromatic (profiles e2e, storybook)<br/>npx chromatic --storybook-build-dir"] --> CH2(["Chromatic Storybook project<br/>light + dark at 360px"])
```

- **What has stories.** Every primitive in `components/ui`, the result-status badges, the score history (#38) and the bottom nav: `*.stories.tsx` beside each component. Components bound to a server action (`PlayerSwitcher`, the Club, Player and League forms, the Team pairing form, #6, the League start form, #7, and the score entry form, #38) have stories too (#189): `preview.tsx` registers `sb.mock("../src/lib/actions.ts")`, so stories import `src/lib/__mocks__/actions.ts` instead and the real module, which needs the request and the API, never loads. Its actions never settle, so a pressed button stays pending; `createLeague` returns a refusal, so the setup form shows its errors. Manager and Admin pages are snapshotted from the E2E suite instead (#187).
- **Setup.** `@storybook/nextjs-vite` with `nextjs.appDirectory` (mocks for `next/link`, `next/form`, `usePathname`). `preview.tsx` imports `globals.css` and sets the font variables the root layout would.
- **Modes.** Each story is snapshotted twice, `light` and `dark`: Chromatic's `colorScheme` sets `prefers-color-scheme`, which swaps the tokens. What changes from the `md` breakpoint (the navigation, #225) adds a third, `desktop`, at 1280px.
- **A second Chromatic project.** Chromatic keeps Storybook and Playwright builds in separate projects linked to the same repo, so the upload uses `CHROMATIC_STORYBOOK_PROJECT_TOKEN`, and each project posts its own checks. Until that secret is set, CI builds the stories and skips the upload.
- **Not in the app.** `.dockerignore` keeps `.storybook/`, the stories and `src/lib/__mocks__/` (and the mock API) out of the production image, so `next build` doesn't type-check them; the CI job's `tsc` covers them.
- **Accessibility** (#232). `npm run test-storybook` serves `storybook-static` with `vite preview` and opens every story in the index, in light and dark at 360px (`storybook-tests/a11y.spec.ts`, its own `playwright.storybook.config.ts`, no app needed). It waits for Storybook's `storyFinished`, so a play's open sheet or list is checked open, and a play that throws fails. Then the e2e suite's `expectNoSeriousA11yViolations`. `UI/On a card` draws the primitives on a card, the stricter background in dark mode. In CI it runs before the upload to Chromatic: a failure leaves the required `UI Tests: social-tennis_storybook` check unreported, so the PR can't merge, and the job that reports that check on Dependabot PRs waits for this one to pass.

The test host runs the real `Program.cs` — including startup migration — against a separate `tennis_test` database on the same Postgres service, so tests are isolated from dev data but identical in behaviour.

`OpenApiContractTests` uses the same host but asserts on the **generated OpenAPI document** rather than on any one endpoint: that no 2xx JSON response is a bare array (ADR-0012), and that every operation outside a short anonymous allow-list both declares a 401 and answers an anonymous call with one (ADR-0017). This is where repo-wide contract rules get enforced when no type-level mechanism can express them; it tests the published wire surface, so it holds regardless of how the C# is written.

## CI

Seven GitHub Actions workflows: `api.yml` and `web.yml`, one per half of the repo (ADR-0002); `infra.yml` for Terraform; `review.yml`, Claude's review on request; `pages.yml` for the how-to guides and wireframes; `deploy.yml`, the release flow above; and `uptime.yml`, the uptime check (#52). In the three check workflows (`api`, `web`, `infra`) every step is a `docker compose` invocation with the same images and commands as local dev — nothing runs bare on the runner. They run on every PR and every push to `main`; a first `changed paths` job in each decides whether the others have anything to do:

```mermaid
flowchart LR
    subgraph apiwf ["api.yml — api/**, compose, contract inputs"]
        T0["format<br/>dotnet format --verify-no-changes"]
        T1["integration-tests<br/>docker compose run --rm api-tests"]
        T2["client-drift<br/>up api → regen client → git diff --exit-code"]
        T6["image-scan<br/>docker compose build api<br/>→ scripts/scan-image.sh (Trivy)"]
    end
    subgraph webwf ["web.yml — web/**, api/**, compose"]
        T5["lint<br/>npm run lint (eslint)"]
        T3["build<br/>docker compose build web<br/>+ assert no mock code in the image<br/>+ scripts/scan-image.sh (Trivy)"]
        T4["e2e<br/>docker compose --profile e2e run --rm e2e<br/>then run --rm --no-deps chromatic (if token set)<br/>report uploaded on failure"]
        T7["storybook<br/>build-storybook + tsc + axe on every story, in the storybook service<br/>then chromatic --storybook-build-dir (if token set)"]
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

**Merging to `main`.** Branch protection requires eight checks of everyone but admins: `format and analyzers (dotnet format)`, `integration tests (HTTP vs real Postgres)`, `OpenAPI client drift`, `lint (eslint)`, `production image build (next build)`, `e2e (Playwright, mocked + real API)`, `UI Tests: social-tennis` and `UI Tests: social-tennis_storybook`. A ruleset on the default branch adds the rest: changes arrive by pull request with one approval and are squash-merged; the branch can't be deleted or force-pushed; and a CodeQL alert at error level, or a security alert of high severity or above, blocks the merge. CodeQL runs as GitHub's default setup (no workflow file), on Actions, C# and JavaScript/TypeScript.

**Image scan** (#114). Both production images are scanned as CI builds them: `web` in the build job, `api` in its own `image-scan` job. `scripts/scan-image.sh` runs Trivy from its official image, pinned by digest (ADR-0029). It fails on a **critical** vulnerability **that has a fix**; anything without a fix, or below critical, is reported only by Dependabot alerts and the monthly base-image PRs. An accepted finding goes in `.trivyignore.yaml` with a statement and an `expired_at` review date, after which Trivy stops honouring it and the scan fails again. The scan runs when its app's files change, so a vulnerability published later shows up on the next PR that touches that app, or the next base-image PR. Locally: `docker compose build api && scripts/scan-image.sh social-tennis-api`.

**Infrastructure.** `infra.yml` runs `terraform fmt -check` and `terraform validate` in the toolbox image when `infra/` changes, with the same always-reports structure as the other two.

**How-to guides and wireframes on GitHub Pages.** `pages.yml` publishes `docs/ui/` to <https://l1em1on1.github.io/social-tennis/> on every push to `main` that changes that folder: the guides (#251) from the root, and the wireframes at `phase-1-wireframes.html`. It copies static files and builds nothing: one job uploads them, and a second deploys them, since a deploy in the same job could look for the upload before GitHub listed it. It reports no check on pull requests.

**Code review.** `review.yml` has Claude (Opus at high effort, through `anthropics/claude-code-action`, pinned by commit SHA) review a pull request when someone with write access adds the `claude-review` label (the owner, or the agent when asked), and comment on it directly (ADR-0029). A finding on a line the PR changed is a comment on that line. Every other finding is listed with its `path:line` in the single summary comment. The job removes the label as it starts, so adding it again asks for a re-review. A step before the review writes the PR's earlier line comments (the bot's and collaborators') to `pr-context/`, so a re-review doesn't repeat open findings. It is advice, not a gate: its check should not be required, a run that fails (a usage limit, or a rejected token) ends green with a comment giving Claude's error and what to do about it, and it builds and runs nothing from the repository.

It bills the owner's Claude subscription through an OAuth token (`claude setup-token`), never API credits. Each run reports what it used (#176). The job summary gets a table of tokens per model, from the result message's `modelUsage`, which unlike `usage` counts subagents and compaction. It also shows the turns and the duration. Claude's summary comment from that run gets a one-line footer with the totals. The dollar figure in both is what those tokens would cost at API prices, not a charge. Only these numbers are read from the run's output. The token is a secret of the `review` environment, deployable from `main` only. The workflow runs on `pull_request_target`, so its definition and Claude's configuration (`.claude/`, `CLAUDE.md`) always come from `main`. The PR's files are checked out, without credentials, into `pr-head/` for Claude to read. It runs only for branches of this repository (not forks, not Dependabot's PRs, not drafts), with tools limited to reading files, reading the PR and commenting, and it posts with the workflow's own token. Until the token is set, it says so and passes. The one-time setup is in the workflow's header.

**Build hygiene.** `api/Directory.Build.props` turns warnings into errors with the recommended analyzers, and `api/.editorconfig` holds the C# style rules `dotnet format` checks. It lives under `api/` because the compose services mount `./api` alone. EF Core's generated migrations are marked `generated_code`. ESLint runs in its own job because `next build` no longer lints.

**Dependency updates.** Dependabot (`.github/dependabot.yml`) opens monthly grouped PRs, minor and patch versions only, for npm, NuGet, GitHub Actions, the Docker base images, the Terraform providers and the compose images (#113). Major versions are ignored and taken by hand; a vulnerability still raises a Dependabot alert. The Playwright image tag is excluded, because it must equal the `@playwright/test` version: bump it by hand on the npm PR.

**Actions are pinned by commit SHA**, with the version in a comment (`uses: actions/checkout@<sha> # v5.1.0`; ADR-0029); Dependabot updates both. The post-deploy check uses the runner's own `curl`.

## Versions and notable pins

| Component | Version | Note |
|---|---|---|
| .NET / ASP.NET Core / EF Core | 10.0 (LTS) | Solution uses the `.slnx` format (SDK 10 default) |
| Npgsql.EntityFrameworkCore.PostgreSQL | 10.0.x | EF Relational pinned explicitly to 10.0.15 to unify versions |
| Microsoft.OpenApi | 2.13.1 | Template's 2.0.0 has GHSA-v5pm-xwqc-g5wc; 3.x breaks the .NET 10 OpenAPI source generator |
| FluentValidation | 12.2.0 | Core package only — validators are constructed, not DI-resolved (ADR-0011) |
| Next.js / React | 16.4 / 19.3 | `output: "standalone"` for the Docker runtime image |
| Node | 24 (LTS) | Container-only, never on the host |
| API runtime image | `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra@sha256:…` | Ubuntu chiseled (#25): no shell or package manager, runs as `app` (UID 1654). `-extra` adds ICU and tzdata. With no shell, compose's healthcheck is the app probing itself (`dotnet SocialTennis.Api.dll healthcheck`, `HealthProbe.cs`); the dev overlay, on the SDK image, keeps a bash probe. Azure probes over HTTP |
| Web runtime image | `node:24-alpine@sha256:…` | Runs as the image's `node` user (UID 1000); the app's files are root-owned, only `.next/cache` is writable |
| Build images | `dotnet/sdk:10.0@sha256:…`, `node:24-alpine@sha256:…` | Pinned the same way, so a build is reproducible |
| Postgres | 18-alpine | Volume mounted at `/var/lib/postgresql` (18+ image layout) |
| openapi-typescript / openapi-fetch | 7.x / 0.17.x | `js-yaml` override in `web/package.json` clears a dev-chain CVE |
| eslint / eslint-config-next | 9.x / 16.4.6 | `typescript-estree`'s `minimatch` is overridden to ^11.0.1 (no fixed 10.x, #133). Drop each override in `web/package.json` once its parent ships a fixed version |
| msw / openapi-msw | 3.0.7 / 2.1.1 | Exact pins. Only the mock API uses them |
| esbuild | 0.28.2 | Exact pin. Bundles the mock API; `overrides` holds Storybook's copy to the same version |
| @playwright/test | 1.65.1 | Exact pin; **must equal** the `mcr.microsoft.com/playwright:v1.65.1-noble` image tag in `docker-compose.yml` (browsers ship in the image). Dependabot ignores the image (named `playwright` there), so both move together by hand on the npm PR |
| @axe-core/playwright | 4.14.0 | Exact pin |
| pg | 8.x | E2E only: seeds the magic-link token for real-API logins |
| chromatic / @chromatic-com/playwright | 18.15.1 / 1.0.0 | Exact pins. The CLI needs git and the full history, hence the whole-repo mount in the `chromatic` service. The plugin pins `storybook` 10.2.13 exactly; `overrides` in `web/package.json` lift it to 10.6.8, and its `esbuild` to the pinned version above, for security fixes (#133) |
| storybook / @storybook/nextjs-vite / vite | 10.6.8 / 10.6.8 / 8.3.8 | Exact pins (#46). `storybook` is a direct dependency and also in `overrides`; the two must stay equal, or npm refuses the install |
| TypeScript (language server only) | 5.x | sbx `toolchain` kit; 7.x ships no `lib/tsserver.js` |
| Chromium / @playwright/mcp (plugin only) | Debian trixie's / latest | sbx `toolchain` kit. Not pinned: the `playwright` plugin's `.mcp.json` asks for `@playwright/mcp@latest`, and Debian's Chromium takes the distribution's security updates. Checked together at 156.0.8078.108 / 1.66.0-alpha (2026-11-27). The e2e suite's pins are the two rows above |
| RTK | 1.2.0 | sbx `rtk` kit; installer fetched at the v1.2.0 commit SHA, `RTK_VERSION` pinned so it never resolves "latest"; it checks the release checksum |
| Terraform / azurerm / neon / cloudflare provider | 1.17.2 / ~> 5.14 / 0.18.0 / ~> 5.19 | `infra/` only. The Neon provider is community-maintained and pinned exactly. Cloudflare 5 renamed the DNS resource to `cloudflare_dns_record` and wants full record names |
| Azure CLI | 2.93.0 | In the infra toolbox image, with the `communication` extension 1.14.0 for `scripts/setup-domain.sh`. Dependabot can't see a CLI extension: bump it by hand from `src/communication/setup.py` in Azure/azure-cli-extensions |
| Trivy | `aquasec/trivy:0.76.2@sha256:…` | The CI image scan (`scripts/scan-image.sh`). Pinned by digest in the script, by hand: Dependabot can't see images named in scripts. Bump to a release published after any advisory on Trivy itself |
| Backup job images | `postgres:18-alpine@sha256:…`, `mcr.microsoft.com/azure-cli:2.92.0@sha256:…` | `infra/modules/backup` only. Pinned by digest in Terraform, by hand: Dependabot can't see images named there. `pg_dump`'s major version must be at least Neon's server version. The restore drill (`scripts/restore-drill.sh`, #52) uses the same `postgres` digest for `pg_restore`, which refuses a newer `pg_dump`'s archive: bump both together. |
| curl image | `curlimages/curl:8.11.1@sha256:…` | `scripts/setup-domain.sh` only (the host may have no curl). Pinned by digest in the script, by hand: Dependabot can't see images named in scripts |
| csharp-ls / typescript-language-server / typescript | 0.28.0 / 6.1.0 / 5.9.3 | sbx `toolchain` kit (`.sbx/kits/toolchain/toolchain.dockerfile`); exact pins. Its stages are pinned by digest: `dotnet/sdk:10.0` (the same digest as `api/Dockerfile`; SDK 10.0.404), `node:24-trixie-slim` (Node 24.22.3), `debian:trixie-slim`. Dependabot doesn't watch `.sbx/`: bump these by hand. Claude Code comes with the claude kit's image, and `sandbox.sh` runs `claude update` on every start |
| Azure.Communication.Email | 1.1.0 | The API's only mail provider SDK (ADR-0020) |
| sbx (Docker Sandboxes) | ≥ 0.51.0 | Kits are `schemaVersion: "3"` (#175): 0.51 made the built-in `claude` agent a v3 kit, which can't be combined with v1/v2 kits. `sandbox.sh` checks the version |

**Bumping a digest-pinned base image** (#25). Each `FROM` in `api/Dockerfile` and `web/Dockerfile` is `tag@sha256:digest`: the tag says what it is, the digest fixes the exact image. Dependabot's `docker` updates (monthly, #113) open a PR that moves both; CI builds and tests it like any change. By hand: `docker buildx imagetools inspect <image>:<tag>` prints the current digest (the `Digest:` line); put it after the tag, then run the API and E2E suites. Keep the tag, never a digest alone, so a reader and Dependabot both know what is pinned.

## Where this goes next

Built: login (#3), the UI foundation (#40), deny-by-default authorization, health and the injected clock (#54), the Admin and Club bootstrap (#18), Player profiles and Club membership (#4), and creating and joining Leagues (#5). Hosting runs on Azure with approval-gated deploys, sign-in emails, hardened images, security headers and a privacy notice (#19, #25, #51, #53). Next is the Phase 1 chain #6 → #7 → #38 → #42, then #10 → #14. Still open for go-live: the cold-start measurement (#26), the rollback demo (#27), and the uptime alert and restore drill (#52). The ticket graph is wired as native GitHub issue dependencies, and each ticket's "Blocked by" section must agree with them.

One decision those tickets depend on is still proposed: ADR-0018 (concurrent Score edits), until #38.
