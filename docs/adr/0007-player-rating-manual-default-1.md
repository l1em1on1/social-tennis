---
status: accepted, superseded in part by ADR-0038 and ADR-0044
---

# Player Rating: manually entered, defaults to 1; derivation from results deferred

A Player's Rating is set and edited by hand by a Manager, and every new Player starts at Rating 1 — there is no unrated state. Nothing computes or updates Rating automatically in v1. The schema keeps Rating a first-class writable field so a calculation can later become another writer of it without restructuring.

Chosen because the club knows its players and a Manager-assigned number is good enough to seed Knockout Brackets and balance Social pairings, while a fair rating calculation is a real design problem (which results count, how much, how fast it moves) that shouldn't block v1.

## Considered Options

- **Compute Rating from League Game history** — the wanted future direction, explicitly deferred; not even partially built in v1.
- **Seed Rating from Level** — rejected: Level is the club's informal grouping (1–5), informational only; nothing computes from it.

## Consequences

Equal Ratings are common — an untouched signup seeds everyone at 1 — so every consumer of Rating (Bracket seeding, Social pairing) must break ties by a deterministic, documented rule, never a run-dependent one. Team Rating remains derived (average of members, per `CONTEXT.md`), never stored.

**Amended (2026-11-18) — hidden from the UI for now (#161).** The owner found Rating confusing while nothing uses it. The web app neither shows nor edits it; the API, the data and `PUT /players/{playerId}/rating` are unchanged, and new Players still start at 1. Editing comes back with ladder ordering (#7) or Knockout seeding (#12), whichever lands first.

**Amended (2026-11-21) — not edited, and not shown anywhere (owner, on #7).** Editing doesn't come back. Rating stays at 1 for every Player, isn't shown anywhere, and may later be calculated automatically, the deferred direction above. Until then everything ordered by Rating falls back to its tie-break: the proposed starting ladder (#7) is the order Players joined, which the Manager reorders. `PUT /players/{playerId}/rating` still exists, with nothing calling it.

**Amended (2026-12-02) — Rating back on Manage, and Level a Club manager's too (#15, ADR-0038).** This reverses the 2026-11-21 amendment. Socials pair by Rating, so the owner brought editing back: a Club manager gives each member a Rating on Manage, beside their Level, worded so each says what it's for. Members still don't see Ratings. Level is no longer the holder's or informational only: a Club manager gives it, 1 to 5 with 5 the strongest, and it limits who may come to a Social. Seeding Rating from Level stays rejected. #322 plans a Rating worked out from League results and scored Socials: the deferred direction above, now on the list.

**Amended (2026-12-11) — a Club rates its members (owner).** A Club manager sets the Rating of a Player who is a member of their Club. Someone who has asked to join is rated once they're let in.

**Amended (2026-12-13) — each Club's own, on the membership (#489, ADR-0044).** A Club's Rating for a member lives on the membership, beside its Level (`ClubMemberships.Rating`), so a Player in two Clubs has a Rating in each, and one Club's managers can't change the other's. That Club's managers, or an Admin, set it (`PUT /clubs/{clubId}/members/{playerId}/rating`, which replaces `PUT /players/{playerId}/rating`); someone asking to join is still rated once they're let in. Every membership starts at 1, and the Rating goes with it: a Player who leaves, or is removed, and comes back starts at 1. The migration gave each membership its Player's Rating, so no draw or proposed ladder changed. It keeps `Players.Rating`, unmapped, for one release, since the revision before reads it while it still serves on the new schema; `DropTypedRatingColumns` drops it a release later (#526). In those seconds of a deploy, a Rating saved through the revision before goes to that column and is lost, and the web before calls a route that's gone, so a Rating set during the switch may need setting again.

**Amended (2026-12-14) — no typed Rating (ADR-0044's amendment, #492).** The owner dropped the Rating a Club manager types: they give a Level, and the Rating is the one worked out from results each night. `PUT /clubs/{clubId}/members/{playerId}/rating` goes, and `ClubMemberships.Rating` stays, unmapped and unread, for one release, and `DropTypedRatingColumns` drops it (#526). Until a Club switches its draws to the worked-out Rating, they go by Level, each member counting as their Level's start, so "Seeding Rating from Level" is no longer rejected. With no typed Rating, no Player sits at a default of 1: a member counts as their Level's start until their first worked-out Rating. The tie-breaks and a Team's Rating as its Players' average stand.
