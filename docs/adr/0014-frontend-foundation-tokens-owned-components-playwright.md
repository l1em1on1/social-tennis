---
status: accepted, superseded in part by ADR-0033 and ADR-0042
---

# Frontend foundation: design tokens, owned components, MSW, Playwright E2E

The web app gets one foundation before feature screens are built, so that every Phase 1 ticket can ship its screen alongside its API instead of leaving UI to the end:

- **Design tokens** as Tailwind 4 `@theme` variables in `globals.css`, with light and dark values. Screens use tokens, never raw colours.
- **Owned UI primitives** in `web/src/components/ui` (Button, Field, Select, Card, Badge, Sheet/Dialog, EmptyState, ErrorState, Skeleton), plus domain-level result badges (played, retirement, walkover, void, pending). Owned rather than a styled third-party kit: the surface is small, mobile-first, and must express the domain's states exactly.
- **A mobile-first app shell**: bottom navigation (Home, Ladder, Profiles), Manage and Admin entries by role, and a "playing as" Player switcher held server-side so a User with several Players (CONTEXT: User) acts as one at a time.
- **MSW in Node mode** with schema-typed handlers (`openapi-msw` over `schema.d.ts`), behind an explicit dev/test flag and excluded from production builds — ADR-0009 put into practice, so screens can be built before or without the API.
- **Playwright E2E as the frontend test seam**, run as a compose service (ADR-0005) against the real stack, with automated accessibility (axe) checks. This settles the seam issue #1 left open. Each feature ticket adds its happy-path E2E; domain rules stay tested at the API seam.

Library specifics (package names, Next.js 16 instrumentation hooks for MSW, Playwright image tags) are confirmed against current docs — Context7 and `web/node_modules/next/dist/docs/` — when the foundation is built, per CLAUDE.md.

## Considered Options

- **UI per screen, after all API tickets** — rejected: UI is what the club actually uses, and leaving it to the end is how it gets neglected.
- **A full component kit** (e.g. a pre-styled library) — rejected for now: more surface than a handful of mobile screens need, and harder to bend to domain states. Headless primitives may be adopted underneath owned components where accessibility is hard (dialogs, sheets).
- **Component tests only (Vitest + Testing Library)** — rejected as the primary seam: server components and server actions do most of the work here, and those are exercised honestly only end-to-end.

## Consequences

Every Phase 1 ticket carries UI acceptance criteria and is done only when its screen and its E2E happy path ship. Mobile wireframes for the Phase 1 screens are produced first so screens are designed rather than improvised. CI gains an E2E job in `web.yml`.

**Amended (2026-11-20): real-API sign-in without an inbox.** The E2E stack sends no email, so a test signs in by submitting the real login form, then replacing the newest unused sign-in link's stored hash with the hash of a token it knows, and redeeming that. Everything but delivery runs for real, and the app has no test-only endpoint. The cost is that one helper, `e2e/support/auth.ts`, knows two table names (one since 2026-11-25: roles are granted through the API, as an Admin would, rather than written to `Users`; #110).

**Amended (2026-11-24): responsive from `md` (#225).** The owner wants a better desktop version. Mobile-first stays: below Tailwind's `md` breakpoint (48rem, 768px) every screen is as it was. From `md` up:

- **Navigation:** the main navigation is a top bar in the header, rather than tabs at the bottom. Between `md` and `lg` (1024px) it shows icons only, with each label still read out, so the header fits a tablet held upright. From `md` a long "Playing as" name is cut short, in full on hover, so the full labels from `lg` can't overflow either. It is one `<nav aria-label="Main">` in the header either way, fixed to the bottom of a phone's screen by CSS, so it comes before the content in reading order.
- **Content:** it widens to `max-w-5xl`. Pages that gain from the width lay out in columns: Home's League cards, the Leagues list, Manage's Club cards (Leagues and the join link | who's in it), a League's Manager page, the ladder's Divisions, and Admin's table-like rows.
- **Narrow pages:** forms, the Match screen, Profiles and the join page stay a centred `max-w-2xl` column (`PageColumn`).

Tap targets stay 44px at every width. A left sidebar was the other option; a top bar was chosen because there are only three to five entries, and it leaves the width to lists and tables.

**Amended (2026-11-24): the Clay court look (#226).** The owner wanted colour and a livelier design. Three directions were tried on the real screens, with the same fixed data, in light and dark: Tennis-ball lime, Clay court and Grass-court purple (branch `prototype/design-directions`). The owner picked Clay court.

- **Tokens.** A cream page, terracotta for the brand and every action (`accent`), warm neutrals, and a warm `shadow-card`. Dark mode uses deep brown with a lighter terracotta. The status colours are unchanged. Every text pairing in use is at least 4.5:1, and `border-strong` at least 3:1, in both themes (the figures are in `globals.css`).
- **Type.** Page titles (`h1`) and card titles are in Fraunces, a warm variable serif loaded through `next/font`. Everything else stays in Geist.
- **Shape and depth.** Buttons and icon buttons are pills; form fields stay rounded rectangles. Cards are rounder, with a soft shadow and a small terracotta mark before the title. Empty states sit on a muted fill with a terracotta dashed edge.
- **Brand.** The header is ruled in terracotta and carries a ball mark in the brand colour, as do the login and sign-in pages and the app icon. The current tab has a terracotta bar on a phone and a pill from `md`.

**Amended (2026-11-24): every component's accessibility is checked in Storybook (#232).** A page, `/dev/ui`, rendered every primitive so the e2e suite could run axe over it in light and dark. It existed only in dev or mocked builds, which made the mocked build a different app from the one shipped. The owner's rule (2026-11-24) is that every environment runs the same code, so the page is gone. The same axe check now runs on every Storybook story, in both colour schemes, after its play. That covers more than the page did: the forms, the ladder and the Match components too. This replaces the owner's decision of 2026-11-18 to keep the page.

- **Considered:** serving `/dev/ui` in every environment to Admins only. It would put a page nobody needs in production.
- **Considered:** Storybook's own test addons. Playwright and `@axe-core/playwright` are already here, and the e2e suite's check is reused as it is.
- **Consequence:** a pairing that no story shows isn't checked in dark mode, so a new component comes with a story, and a new pairing on a card goes into `UI/On a card`.

**Amended (2026-11-24): the mock API is a separate service (#233).** MSW no longer runs inside the app behind a flag. Both e2e projects run the production image; `web-mock`'s `API_URL` is the mock API (ADR-0033).

**Amended (2026-11-25): a word under an icon, Division marks, and space between buttons (#255).** The owner asked for icons in place of row buttons such as Leave out and Settle, for a smaller way to show a Division beside names, and for more space between stacked buttons.

- **An icon with a small word**, on one 44px button, where the icon isn't plain alone: a phone has no tooltip, and a person with a minus could be Leave out or Remove. Arrows are icons only. Every one is as high as the pill it replaces and narrower.
- **Words only** on a page's main action, and where a slip can't be undone by whoever it's about: a League's Approve and Reject.
- **A row that only opens something is the link**, with a chevron: Settle opens the Match screen.
- **A Division beside names** is its number in a ring, read out as "Division 1". Titles, sentences and lists of options keep the words. Considered: letters (A, B, C). Divisions are numbered in the API and on every screen, so that would be a change of its own.
- **16px between buttons, one above another**, and 8px from a button to its own hint. `e2e/support/spacing.ts` checks it at 360px.

**Amended (2026-11-25): the Hard court look (#254), replacing Clay court.** The owner found Clay court "too much like the financial institution website": serif titles on cream, one muted accent and hairline outlines. Five new looks were tried over the real app, each changing type, shape, colour and header together: Hard court, Sticker, Strawberries, Seventies and Scoreboard (branch `prototype/looks-2`). The owner picked Hard court.

- **Tokens.** A pale blue page, the court's blue (`court`) for the header and every card's title, ball yellow (`ball`) for the main action on a page, and blue (`accent`) for links, secondary buttons and marks. Dark mode is a night court: deep navy, the same yellow, a lighter blue. The status colours are unchanged. Every text pairing in use is at least 4.5:1, and `border-strong` at least 3:1, in both themes (the figures are in `globals.css`).
- **Type.** Big Shoulders, tall like a scoreboard's, for the app's name, page titles, card titles and a Game's score; Figtree for everything else. Page titles and names keep their own capitals: "CHRIS LEE V ALEX CARTER" reads badly. Card titles and the app's name are in capitals.
- **Shape.** A card's title sits on a band of court blue ruled with a white line, as the header is. Corners are squared off; badges and round icon buttons stay round. Primary buttons are yellow with a shadow under their edge; secondary ones are outlined in blue.
- **On the court.** The header's own parts (the switcher, the tabs from `md`) take the court's colours through an `on-court` utility that redefines the tokens, so the shared components need nothing of their own.

**Amended (2026-12-04): drag to sort, from a library (#343).** The owner picked a Social week's planner (M3 on #16) whose list sorts by dragging a handle. The wireframes chose up and down buttons over dragging for the League start's ladder: easier with a thumb and a screen reader (`docs/ui/README.md`). That still holds, so dragging is added beside them, not instead.

- **Dragging is for the pointer alone.** The buttons stay the keyboard's and screen reader's way (WCAG 2.1.1, and 2.5.7's single-pointer alternative). The handle is `aria-hidden` and takes no focus.
- **A library underneath, as this ADR allows where it's hard:** `@dnd-kit/react`, the line dnd kit's docs maintain (`@dnd-kit/core` is their legacy one). It handles pointer, touch and pen, a finger after a short hold, scrolling while dragging, and the drop's animation. Its keyboard sensor and Accessibility plugin are left out: they'd make each handle a second tab stop, with English words of their own.
  - *Considered:* `@dnd-kit/core`, stable but no longer developed; `@hello-pangea/dnd`, whose drag handles are keyboard controls as it comes; and dragging written here on pointer events, without scrolling while dragging.
  - *The cost:* the library is before 1.0, so it's pinned exactly. It injects its styles as `<style>` elements, which the CSP allows only with the nonce. The nonce is the document's, read in the browser: one from `headers()` would be stale after a move to another page in the app.
  - *And its renders (2026-12-05, the owner's review of #349):* it runs its drag's events in a React transition and ends a drop only once that has rendered. A save still going is a transition too, and React holds every transition back until all are done, so a drop made while the last move saved hung until it had: in Storybook, whose saves never end, for good, and no other drag could start. So the drop is rendered at once, outside the transition (`flushSync`), and the pointer is followed through the library's monitor (`useDragDropMonitor`), which runs outside it. A test drags the list's story again and again (`storybook-tests/drag.spec.ts`): the e2e saves end too quickly to hold one open.
- **One owned component wraps it** (`SocialListPlanner`), so a screen never uses the library directly.

**Changed (2026-12-04): the whole name, and tap to move (the owner's review of #347).** The handle was too small to find with a thumb, and ⋯ with its up and down buttons was a step the owner didn't want. A name is now one toggle: dragged by pointer (a mouse once it moves 5px, a finger after a 250ms hold, so a swipe still scrolls the page), or tapped, then tapped where it goes, as the draw swaps two names (ADR-0038). The tap is the single-pointer alternative WCAG 2.5.7 asks for, and the keyboard's and screen reader's way (2.1.1), so the handle, and the buttons, are gone. The League start's ladder is to sort the same way (a follow-up).

**Changed (2026-12-05): the League start's ladder sorts the same way (#357).** Its Teams are toggles to drag or to tap, with no arrows, as the owner decided on #347's review. The parts both lists share are in one owned module, `components/ui/drag-sort.tsx` (the pointer sensor's settings, the plugins with the nonce, telling a slow tap from a drag, the drop rendered at once and the pointer followed through the monitor, and the toggle), so the one owned component above is now that module and its two users.

- **Each Division is a sortable list of its own,** and dnd kit moves a dragged row between them (dndkit.com, "Multiple sortable lists"). On the drop, the lists as seen are the ladder's order, the Divisions keep their sizes, and each Division's list is remounted, so React never meets a row the library moved, and the library never keeps a place it counted before. With no row left to glide into place, the drop animation is off: until it ends, the library starts no other drag, and a finger on the next row within 250ms of a drop did nothing (#358's e2e). *Considered:* moving the rows by React state as the drag goes over each one, which keeps the Divisions' sizes while dragging; it needed the library's collision internals to drag a row back, so it was dropped.
- **The line between two Divisions keeps its arrows.** It's a Division's size, not a Team, so sorting doesn't move it. *Considered:* a line dragged as a row of its own (rules of its own: it can't pass another line or leave a Division under 2, and what a tap on it means), and letting a Team dropped across a line change the sizes (swapping two Teams across a line would then take two moves and a fix to the line).
- **Closing a Stage keeps its ▲ ▼** (`StageCloseForm`). They order the Teams of a tie, usually two, and nothing there drags: one tap swaps a pair, where tap to move takes two.


**Amended (2026-12-05): e2e arranges through the API, as the persona who would have (#291).** Fifteen of `leagues.spec.ts`'s 21 tests built their starting League by clicking through Manage, Start and Score entry, the screens other tests are about, so a label changed on one screen rewrote tests of another. The owner agreed (2026-11-29) that a test's preconditions are arranged through the real API, as the persona who would have arranged them, and that each screen is clicked by its own tests.

- **States, by name.** `e2e/support/scenarios.ts` makes a League not yet started, or a started one, with a few knobs, and returns it with its Manager and Players as personas, its Teams, its Games and its dates. A test then clicks only through the behaviour it asserts.
- **As the League's own Manager.** A new User, signed in through the API and made a manager of the suite's Club by the suite's Admin, creates and runs the League, so who created it, who runs it and "recorded by a manager" are what the clicks would have made. The Admin only grants the role.
- **Becoming a persona** plants the session cookie (`st_session`, holding an API session) in the test's browser, and only for someone the test asks to be. Signing in through the login screen stays for the tests about signing in.
- **One helper still knows the sign-in table:** the API sign-in takes its link from `takeNewestMagicLink`, as the login form's does (2026-11-20, above).
- **One typed client.** Everything e2e sends the API goes through `openapi-fetch` on the generated `paths`, as the app's own calls do, so a route or a body the API no longer has fails `tsc` (run in the e2e CI job). It replaced three hand-written, untyped callers.
- **Dates from today,** returned to the test: a started League began before today, so a Score can be dated, and its Stage ends well after.
- **Kept clicking:** creating and setting up a League, the Start screen, and one golden path from a Player's first Score, through a correction, to the close.

*Considered:* a seeding endpoint for tests, which the app doesn't have and, being the same app in every environment (ADR-0033), mustn't; and writing the rows to the database, which skips the API's rules and ties the tests to its tables. *Not done:* sharing scenarios with the API's integration tests (the two suites use the same names for the same states), and a test clock.

**Amended (2026-12-05): server actions run in stories too (#288).** Stories now run the real server actions against a scripted API, so a write's triage is tested without the e2e stack: see ADR-0042.
