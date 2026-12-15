---
status: accepted
---

# Frontend foundation: tokens and owned components

Each feature ships its screen with its API. Without a shared foundation every screen would bring its own colours, controls and layout. How the parts fit is in `docs/architecture.md`, "Web app shell".

## Decision

- **Design tokens only.** Colours are semantic tokens in `web/src/app/globals.css`, with light and dark values. Tailwind's default palette is cleared, so a raw colour doesn't exist. The look (Hard court) is those tokens and the fonts in `layout.tsx`.
- **Owned components.** Screens build from `web/src/components/ui/`. The surface is small, mobile-first, and has to show the domain's states exactly.
- **A library underneath only where the interaction is hard.** Drag to sort uses dnd kit. What its two users share (the sensors, the tap-or-drag rule, the nonce the CSP needs) is in one owned module, `components/ui/drag-sort.tsx`; the two are the starting ladder and a Social's list.
- **Mobile-first, responsive from `md`.** One shell for every signed-in page: navigation at the bottom on a phone and in the header from `md`, and content that widens into columns where a page gains from it.
- **Accessible by default.** Text contrast meets WCAG AA in both themes, tap targets are at least 44px, and anything done by dragging can be done by tapping. Axe checks every story and the pages the e2e suite passes through (ADR-0009).
- **Every interaction shows it's working,** through the shared submit buttons and links.
- **A component has a story beside it; a page doesn't.** Pages are reviewed from the e2e suite's fixed world (ADR-0009).

## Turned down

- **A full styled component kit.** More surface than a handful of mobile screens need, and harder to bend to the domain's states.
- **Building every screen after the API was done.** The UI is what the club uses, and leaving it to the end is how it gets neglected.
- **A left sidebar on wide screens.** There are only a few entries, and a top bar leaves the width to lists and tables.

## Consequences

- A colour pairing that no story shows isn't checked for contrast, so a new pairing gets a story.
- dnd kit is before 1.0, so it is pinned exactly (`docs/architecture.md`, "Pins"). It injects styles, which the Content-Security-Policy allows only with the nonce (ADR-0004).
