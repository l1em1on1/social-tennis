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

**Amended (2026-12-14) — worked out from each member's Level, and built (#491).** The owner answered the build tickets' questions on 2026-12-13 (#491, #490, #492). A nightly job (`work-out-ratings`) replays each Club's counted games, and Club managers see the result on Manage beside the typed Rating. The text above stands except where this says otherwise.

- **A Rating starts at the member's Level in the Club,** not at a typed number: this replaces "A Club manager's number is the starting point". Level 1 starts at 1,000 and each Level 400 higher, to Level 5 at 2,600, so a Player one Level up is expected to win about 10 games in 11 and Levels stay steady. A member with no Level, a Player who has left the Club or been deleted, and a guest start at 1,000. The typed Rating stays as it is, beside the worked-out one, and draws and proposed ladders read it until the Club's switch (#492).
- **A Level change** is recorded with its time from now on, and a Level given before counts as given before every game. Straight after a change, the Rating moves only in the change's direction (owner, 2026-12-14, on #491, replacing a rule that fitted it into the new Level's band either way, under which a raise could lower it): raised, or given with none before, a Rating below the new Level's start is lifted to it; lowered, one at or above the next Level's start comes down to the new Level's start; otherwise it's left alone. Games before still count, and later ones move it from there. No faster start for newcomers: their managers set their Level.
- **One game moves each Side** by 16 × margin × weight × (result − expected): the result is 1 for the winner and 0 for the loser; expected is Elo's, 1 / (1 + 10^((other − own) / 400)), a Side's Rating being its Players' average; the margin is 1 + 2 × (the winner's share of all games played − ½), 1 to 2. Both Players of a Side move by its amount. So a 6–4 6–4 win between equals moves each Side about 10, 6–0 6–0 twice as far as the narrowest win, and no game 32 or more.
- **A Walkover doesn't count,** as a Retirement doesn't. A Social's games count at the weight its managers set (#490): in full, half (a new Social's, and every one from before #490) or not at all, and its scored games keep counting by it after it stops keeping scores.
- **A guest** starts at 1,000. Once the switch is built, one given a Level on the week starts at that Level's start, and a draw reads that (#492).
- **What the owner left to the build,** as built: a level score at a Social counts as half a win to each Side, by the narrowest margin; a win on Sets with fewer games than the loser is the narrowest margin; a Level given on a date counts before that date's games, which have a date and no time, and within a date League Games come before Social games; only current members get a worked-out Rating, and one who has joined since the last run has none until the next.

The "Still open" list is answered: how far a game moves a Rating, above; today's typed Ratings and a new member's typed 1 aren't mapped onto the scale, since the replay starts from the Level; a Walkover doesn't count; a Player who has left or been deleted starts at 1,000; a Social's scored games keep counting after it stops keeping scores; and a guest starts at 1,000, or at the Level picked on the week once #492 is built, which a draw then reads.

**Amended (2026-12-14) — the Club's switch from Levels, and the typed Rating dropped (#492).** The owner decided on 2026-12-13 how a guest counts once the switch is on, and on 2026-12-14, reviewing the switch, to drop the Rating a manager types: it said what the Level says, and two numbers for one thing confused. The text above stands except where this says otherwise.

- **The typed Rating goes.** A Club's managers give each member a Level, and the only Rating is the one worked out from results: this replaces ADR-0007's typed Rating, and "Shown first, used later" above now means used once switched on, with draws going by Level until then. Its route (`PUT /clubs/{clubId}/members/{playerId}/rating`) goes, and so does the Rating in the members list. Its column, and a guest's, stay unmapped for one release, since the revision before reads and writes them while it still serves on this schema; `DropTypedRatingColumns` drops them a release later (#526). A Rating saved through the revision before in those seconds of a deploy is never read.
- **Each Club has a switch,** off for every Club to begin with (a database default, so the revision before still inserts Clubs with it off during a deploy). Its managers, and Admins, turn it on or off on the Club's Manage page, under "Ratings".
- **Off, draws go by Level.** A Social's draw and a League start's proposed ladder count each member as their Level's start, as the replay starts them. On, they read the worked-out Rating, and a member without one yet, before the first run after they joined, counts as their Level's start. Either way, a Player who has left the Club counts as 1,000, as the replay starts them. One rule decides which Rating counts for whom (`Membership/ClubRatings.cs`), and every reader goes through it, so the screens that show a Rating to its managers follow the switch too: a League's participants, Join Requests and Teams, the start's proposal, and a Social's list. Who sees a Rating doesn't change.
- **A guest** is added with an optional Level, 1 to 5, kept on the week, whatever the switch says. The draw counts them as that Level's start, or 1,000 with none, and the nightly replay starts them there.
- **A Level saved moves the Rating at once,** by the Level change's rule above, in the same save as the change's record, so its managers see it straight away and a draw made before the night's run reads it. A member with no worked-out Rating yet keeps none. Two saves at once take turns, the second fitting from the Level the first left, under a lock on the membership's row.
- **Switching doesn't draw or start anything again.** What's worked out after it, a draw made, a river's next round, a proposal, reads the Rating switched to.
