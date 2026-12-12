---
status: accepted
---

# Writes go through one module: forms work without script, refusals keep the API's type in the URL, and stories run the real actions

`web/src/lib/actions.ts` held 48 server actions, and each restated the same steps: get the session's client, call the API, throw "… failed with …", tolerate a 404 as a lost race, `revalidatePath`, `redirect`. A refusal reached its page in three hops, as bare strings: the API's `type`, then a code the action renamed into the URL (22 codes, under 12 parameter names), then words in a table the page kept by hand. Storybook replaced the whole file with 48 stand-ins that never answered, so only e2e reached any of it (#288).

The owner agreed the design on 2026-11-29, from four compared on #288. One module, `web/src/lib/writes/`, now sends every write through the BFF, triages the API's reply, and lands it: the refresh, the redirect, and the notice in the URL. Pages ask the same module what they were sent back with. #288's first step built it and moved three actions onto it, one of each shape: `turnOnJoinLink` (quiet), `unpairTeam` (a notice) and `closeStage` (the form's state, a notice, and a landing). The other actions follow, area by area, then the pages, then the policy below.

**Amended (2026-12-12): the join link refreshes its Club's page.** The Decision's example says the join link refreshes only `/manage`. Since the Manage pages became one per Club (#387), its three actions refresh `/manage/clubs/{clubId}`.

## Decision

### Forms work without script

- **A plain form posts to its server action, and comes back by redirect,** with its notice in the URL. It works before the page's script has loaded, or without it (Next.js docs, "Mutating data": forms that call Server Actions are submitted even if JavaScript hasn't loaded).
- **Only a form that must keep what was typed uses `useActionState`:** `createLeague`, `submitScore` and `closeStage`. Their actions use `writeForm`, which returns the API's 400 messages as the form's state, with nothing refreshed; the rest is as for any write.

### Refusals keep the API's type, and travel in the URL

- **One reserved query parameter:** `?notice=<slot>.<code>`. A slot is a place on a page that says what became of a write.
- **The code is the API's `type`** (ADR-0017), unchanged, where the reply has one (`?notice=teams.on-the-ladder`). A refusal the API sends with a bare status gets a web name for the status: `conflict`, `name`, `limit`, `admin-kept`. Confirmations travel the same way (`?notice=stage.closed`).
- **Each page or form declares its notices beside itself, words included** (`notices.ts`), and the actions land on those declarations, so a code can't be sent that has no words. The same `type` can have different words in different places: each place is its own slot. A code a slot doesn't declare shows nothing, and only the slot's own keys count, so `?notice=teams.toString` is nothing.
- **The URL is the module's implementation.** Actions say where they land (`teamNotices.at(page).on(409, "conflict")`); pages read what they declared (`teamNotices.read(await searchParams)`, typed words or nothing). Neither writes the parameter.

### Stories run the real server actions

This amends ADR-0014, which says server actions are exercised honestly only end to end.

- **Storybook mocks the seam, not the actions:** `src/lib/api/server.ts`, whose `apiWithSession()` hands the real actions a scripted client (`src/lib/api/__mocks__/`). It's openapi-fetch's own client, answered by a middleware instead of the network, so an action reads a scripted reply exactly as it reads the API's.
- **A story scripts the API's reply,** presses the button, and asserts on `redirect`, `revalidatePath` and the words, through the Next.js framework's own mocks. Every way a write can go is reached from a story, and the `test-storybook` CI step runs every play. One story makes the round trip: the action's redirect, read by the page's declaration, and its words on screen.
- **A call nothing scripted never answers,** as the stand-ins didn't, so a pressed button stays pending. The owner checks interactions in Chromatic's Storybook, and that's what a press shows there.
- **e2e stays as it is,** the seam for the screens against the real API.

### The module

- **`write(send, triage)`** for a plain form, **`writeForm`** for the three `useActionState` forms, and **`ids(formData, …)`** for the id checks (ADR-0027). Actions stay `export async function name(formData)` in the `"use server"` file. That file can export only async functions, so the declarations live under `app/`, beside their pages, and `lib/actions.ts` imports them.
- **A pure core and a thin runner.** `writes/core.ts` turns the reply into an outcome, and the outcome into steps; it imports nothing from Next.js and doesn't use the `@/` alias. `writes/index.ts` runs the steps.
- **The triage's order is fixed:** a 2xx refreshes, then lands with its notice, or returns; a 401 goes to sign in; `writeForm` only, a 400 with `errors` is the form's state; a 409 the action declared already so refreshes, as a lost race does; the action's refusal rules, in order, the first that matches redirecting without a refresh; a 404, or a status the action tolerates as a lost race, refreshes, then lands without the notice; any other 409 lands with a generic notice, or refreshes quietly; anything else throws to the error page.
- **Each action declares exactly what it tolerates,** as it did before: a landing that differs when a race was lost (`?started=1` only on success), what refreshes (the join link refreshes only `/manage`).
- **A thrown error names the call** from the call itself, method and path: `DELETE /leagues/…/teams/… failed with 500`. No action writes a description.
- **`write` may never return:** `redirect` throws (Next.js docs, `redirect`), so it's awaited or returned, never inside `try`.
- **No new seam.** `apiWithSession()` stays the only one, with two adapters: the session's client, and the scripted one in Storybook.

**Amended (2026-12-10): what the Socials needed** (#288's second step). Their actions do three things the first areas' didn't, so the module gained one of each:
- **`writeCall`**, for an action a client component calls from a tap or a drop, rather than a form posting it: a move on a week's list, a swap in its draw. It triages as `write` does, but hands a refusal back as the URL that says why. The component takes back what it showed, then goes there.
- **`inForm`**, on `writeForm`: the action's own words for a refusal that the form shows itself. A Social's settings refused by a 409 would otherwise redirect, and lose what was typed. `createSocial`, `updateSocial` and `updateSocialWeek` join the three `useActionState` forms above.
- **`refreshRefused`**: a refusal that refreshes before it lands, as a lost race does. A score or a change to the draw is refused because the draw changed under the page, so the page comes back with it as it is now.

### After the move, one commit each

- A 401 redirects to `/login`, as `getViewer` already does on a page load, and with the join link's code if it was on one: both ask `signInPath` (`lib/sign-in.ts`). It's triaged right after a 2xx, so no action declares it.
- A 404 on any write refreshes quietly: what it was about has gone, or isn't theirs any more, and the page shows that. It's a lost race no action declares, unless a refusal rule has words for it (a partner who left the Club).
- A 409 with no words gets a generic notice on actions that already land on a page; quiet actions stay quiet. An action can declare the conflicts that mean "already so" (`alreadySo`), which are lost races.
  - **The notice is the module's own** (`pageNotices`, `?notice=page.conflict`): the app's layout shows it above every page (`PageNotice`), so no page declares it.
  - **The page is where the write lands.** Where only the API's answer says which, as for a new League's, a 409 nobody expected is still the error page's.
  - **Quiet is a write that lands nowhere,** even one with refusals of its own (asking to join a League). Going through later wouldn't take the notice out of the URL, and it would read as that later write's failure (#384's review).
  - **An action's own catch-all for a 409 stays where its words are as general** (`conflict`, `changed`), **and goes where they named one cause** (`not-in-game`, "Only the players in this game can enter its score"), which a 409 of another type may not have.

## Considered options

- **`useActionState` for every form.** Rejected: every form would need script and a client component, and a refusal would be gone on reload. It stays for the three forms whose typed values must survive a refusal.
- **Per-page parameter names and renamed codes,** as before. Rejected: the three hops, and a code that can exist without words.
- **Keeping the actions' stand-in.** Rejected: 48 hand-kept copies that tested nothing of the real actions. `actions.ts` changed in 35 of the last 80 commits to `web/` before this, and 16 of those changed the stand-in too.
- **The mock API, or MSW, answering the stories.** Rejected: a second seam, matched by URL rather than by the call the action makes, and stand-ins are separate services (ADR-0033). Scripting the one seam needs neither.
- **Unit tests of the core in a second runner.** Rejected: the stories reach every branch, through the real actions, in the runner CI already has.

## Consequences

- `actions.ts` stays one file until every action has moved; whether to split it is decided on its size then.
- Until #288's third step, a page whose actions haven't moved keeps its own `?error=` codes. The League's Manager page reads both: the moved action's notices from the declaration, and the others' codes by hand, with the declaration's words.
- The scripted client lives under `__mocks__/`, so `.dockerignore` keeps it out of the production image, as it does the stories, and nothing the app's routes import reaches it.
- ~~Typed refusal codes in the API's contract follow this work: until then a `type` is a string the declarations name.~~ Since 2026-12-11 the contract carries them (ADR-0017): a declaration names the API's codes, or one of the few the web gives itself, or it doesn't compile.
