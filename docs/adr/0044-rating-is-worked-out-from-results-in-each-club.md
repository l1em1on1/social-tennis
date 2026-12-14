---
status: accepted
---

# Rating is worked out from results, in each Club

**Amended (2026-12-14) — a Social's weight is built (#490).** Its managers set how much its games count, in full, half or not at all, on its settings page while it keeps scores, and every Social from before counts half. One that stops keeping scores keeps its weight, hidden, and its scored games still count by it; the setting shows unchanged if it keeps them again (owner, 2026-12-13, on #490). That settles the open question of a Social's scored games once it stops keeping scores. Nothing reads the weight yet: the nightly recompute does once it's built.

ADR-0007 made Rating a number a Club manager types, 1 for every new Player, and put off working it out from results. Most Players are still at 1, so Social draws and the League start's proposed ladder fall back to their tie-breaks. The owner asked on 2026-12-02 for a Rating worked out from results (#322). On 2026-12-11 the owner decided that each Club rates its own members. On 2026-12-12 the owner answered the plan's four questions one by one, on #322: a manager's number, who sees it, Socials' weight, and when it's used. The rest of the plan (how a Rating moves, what counts, the nightly recompute and the scale) was the proposal those questions were put on, taken as agreed rather than asked on its own. Nothing of it is built yet: the build tickets are on #322.

## Decision

- **Each Club has its own Rating for each member,** as it has its own Level (ADR-0038, #340). A Player in two Clubs has a Rating in each. This replaces "Rating is the Player's, one across all their Clubs".
- **Results move it.** After each game, both Sides move by how they did against what their Ratings predicted, as in an Elo rating. Beating a stronger Side moves a Rating further, and so does a wider margin: 6–0 more than 6–5. Doubles partners move together.
- **What counts:** scored League Games, and games at Socials that keep scores, for whoever actually played, a Substitute included. A Retirement doesn't count, though Standings count it as played. Social games have no Retirement, so this is League Games only.
- **A Social's managers say how much its games count:** in full, half, or not at all. A new Social starts at half, since its games are shorter. The setting is offered only while the Social keeps scores, and a change applies to all its games, past ones too.
- **Worked out afresh each night from every result,** by a scheduled job (ADR-0019's jobs). A corrected or overridden Score then fixes itself, with no undoing of later games.
- **The scale starts at 1,000,** so there's room to go down.
- **A Club manager's number is the starting point.** Each night's run replays every game from each member's current typed number. Changing the number shifts the whole history from the new one: games from before the change still count.
- **Who sees Ratings doesn't change** (ADR-0024): Club managers; League managers, for the Players in their Leagues or asking to join one; and Social managers, for those on their lists. Members don't.
- **Shown first, used later.** A Club's managers see the worked-out Rating beside the typed one. Social draws and the League start's proposed ladder keep using the typed one until the Club's managers switch the worked-out one on, on the Club's manage page. Knockout seeding (#12) reads whichever the Club uses.
- **The privacy notice says a Rating is worked out from results** before any of this goes live (ADR-0024).

**Still open, for the build tickets:** how far one game moves a Rating; how today's typed Ratings (1 to 10,000, most at 1) map onto a scale that starts at 1,000, and what a new member's typed number is (1 today: there's no unrated state); whether a Walkover counts; where the replay starts a Player who has left the Club or been deleted, whose typed number goes with the membership while their games stay; what happens to a Social's scored games once it stops keeping scores, when its weight is no longer shown; and whether the replay starts a guest from the Rating typed for them on the week or from 1,000, and which one a draw reads for a guest after the switch.

## Considered

- **Typed only, as ADR-0007 has it.** Nobody keeps the numbers up to date, so most Players stay level.
- **A manager's number that overrides results.** The manager would have to keep every number up to date by hand.
- **Moving a Rating as each Score lands,** instead of each night. A corrected Score would have to undo every later game it moved.
- **Social games counting the same as League Games, or not at all,** for every Social. One Social's games aren't another's: its managers know which.
- **Using the worked-out Rating from day one.** Its managers would have no time to see whether it looks right before it changes their draws.
- **Showing members their own Rating, or everyone's.** That's profiling made visible, for a later decision.

## Consequences

- ADR-0007 is replaced for how a Rating is set: no longer typed only, nor deferred. Its default with no unrated state, its tie-breaks and a Team's Rating as its Players' average stand. ADR-0038's "Rating stays the Player's" goes.
- ADR-0024's "Rating … stays with the Former player" goes: a Former player is in no Club, so their typed Ratings go with their memberships, as Level does. Where the replay starts them is still open (above).
- `CONTEXT.md` says what's decided and what's built so far, until the build tickets land.
- One more nightly job, which reads every scored game of a Club.
