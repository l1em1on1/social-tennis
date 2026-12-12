---
status: accepted
---

# Rating is worked out from results, in each Club

ADR-0007 made Rating a number a Club manager types, 1 for every new Player, and put off working it out from results. Most Players are still at 1, so Social draws and the League start's proposed ladder fall back to their tie-breaks. The owner asked on 2026-12-02 for a Rating worked out from results (#322). On 2026-12-11 the owner decided that each Club rates its own members, and on 2026-12-12 the owner agreed the plan below, question by question, on #322. Nothing of it is built yet: the build tickets are on #322.

## Decision

- **Each Club has its own Rating for each member,** as it has its own Level (ADR-0038, #340). A Player in two Clubs has a Rating in each. This replaces "Rating is the Player's, one across all their Clubs".
- **Results move it.** After each game, both Sides move by how they did against what their Ratings predicted, as in an Elo rating. Beating a stronger Side moves a Rating further, and so does a wider margin: 6–0 more than 6–5. Doubles partners move together.
- **What counts:** scored League Games, and games at Socials that keep scores, for whoever actually played, a Substitute included. A game that stopped early doesn't count.
- **A Social's managers say how much its games count:** in full, half, or not at all. A new Social starts at half, since its games are shorter. The setting is offered only while the Social keeps scores, and a change applies to all its games, past ones too.
- **Worked out afresh each night from every result,** by a scheduled job (ADR-0019's jobs). A corrected or overridden Score then fixes itself, with no undoing of later games.
- **The scale starts at 1,000:** a Rating with no manager's number starts there, guests included, so there's room to go down.
- **A Club manager's number is the starting point.** Results move a Rating on from it, and changing it starts the Rating again from the new number.
- **Who sees Ratings doesn't change:** Club managers, and the Social managers who see them on their lists today (ADR-0024). Members don't.
- **Shown first, used later.** A Club's managers see the worked-out Rating beside the typed one. Social draws and the League start's proposed ladder keep using the typed one until the Club's managers switch the worked-out one on, on the Club's manage page. Knockout seeding (#12) reads whichever the Club uses.
- **The privacy notice says a Rating is worked out from results** before any of this goes live (ADR-0024).

**Still open, for the build tickets:** how far one game moves a Rating, how today's typed Ratings (1 to 10,000, most at 1) map onto a scale that starts at 1,000, and whether a Walkover counts.

## Considered

- **Typed only, as ADR-0007 has it.** Nobody keeps the numbers up to date, so most Players stay level.
- **A manager's number that overrides results.** The manager would have to keep every number up to date by hand.
- **Moving a Rating as each Score lands,** instead of each night. A corrected Score would have to undo every later game it moved.
- **Social games counting the same as League Games, or not at all,** for every Social. One Social's games aren't another's: its managers know which.
- **Using the worked-out Rating from day one.** Its managers would have no time to see whether it looks right before it changes their draws.
- **Showing members their own Rating, or everyone's.** That's profiling made visible, for a later decision.

## Consequences

- ADR-0007 is replaced: Rating is no longer typed only, nor deferred. ADR-0038's "Rating stays the Player's" goes with it.
- `CONTEXT.md`'s Player Rating changes when the per-Club Rating is built.
- One more nightly job, which reads every scored game of a Club.
