---
status: accepted
---

# Socials are weekly series, run by Social managers, with a draw per session

The V1 spec (#1) and the first #15 and #16 had a Social as a one-off: a date, a court count, first-come-first-served RSVPs and one set of Games. The owner described the club's real socials on 2026-12-02, in a grilling recorded on #15 and #16: they are weekly, the courts are decided as interest comes in, several kinds of draw are played, and someone other than the Club's managers may run them. This records the design agreed then. #15 and #16 hold the full plan and its acceptance criteria.

## Decision

**Who**
- **Social manager** is a third kind of Club role (`ClubRoles`, kind `SocialManager`), beside League manager (ADR-0034). A Club's managers give and take it, to someone with a Player in the Club. A Social manager runs the series they create or are given; a Club's managers run every series.
- **A person can hold League manager and Social manager at once.** `ClubRoles` holds one row per Club, User and kind. A Club manager holds that one role, which covers both: making someone a Club manager replaces their other rows, and taking it leaves none behind.
- **Until Socials exist, the role gives nothing:** it is given, taken and listed, and is no standing in the Club (no Manage, no 403 where an outsider gets 404).
- **Level becomes a Club manager's to give, like Rating** (amends ADR-0007). It is the club's grouping, 1 to 5, and 5 is the strongest. It limits who may come to a Social, so a member can't choose their own. Members see it on Profiles. Rating is back on Manage beside it, because Socials pair by it.
- **Level is the Player's, across all their Clubs, as Rating is** (#327 review). It is stored once on the Player, and a manager of any Club the Player is in, or has asked to join, may set it, as for Rating (`Policies.PlayerManager`). So with two Clubs, one Club's manager can change the Level the other's Socials are limited by. The app runs one Club, and a Player is rarely in two; a Level per Club, on the membership, waits for a second real Club (ADR-0003), and would need a data migration then.

**A series and its sessions**
- A series has a name, a weekday, start and end times, a round length, a usual number of courts, a draw format, singles (none, allowed, or singles only), limits (a Level range, a gender, or both) and "Keep scores" (off by default). It runs weekly until its manager ends it. A single week can be cancelled, and can change its own times, courts, format, singles and note.
- The next session opens for replies when the one before ends. The manager can open any future week early.
- A member's Player replies In, Maybe or Out, until the session starts, and each week starts empty. Limits are checked when a member replies; a manager's own additions skip them.
- **The list is the order of replies, which the manager may change.** Places are cut from its top: courts × 4, or × 2 for singles only. Nobody sits out a round: the rest wait, and move up as others drop out or courts are added. Maybes are never placed.
- A Social manager may add a **guest**, someone with no account, by name, with an optional Rating. Guest names are kept with their sessions for 24 months, then shown as "Guest".

**The draw**
- The manager makes it, any time before the start, from the top of the list. Rounds are the session's length divided by the round length.
- Three formats: **full redraw** (each round mixed afresh, with even sides), **neighbouring courts** (similar levels share a court, and players shift to the next court each round) and **up and down the river** (only round 1 is drawn; winners move up a court, losers down, and pairs split, on court).
- Strength is Rating, then Level, then the list. Even games come first, then as few repeated partners and opponents as can be. The same list always gives the same draw.
- The manager can swap any two names, in any round or from the waiting list. A drop-out after the draw is replaced by the next one waiting; a change of courts offers a new draw, which keeps the list's order.
- Scores, where kept, are games per side, final on entry and correctable by anyone in the game or the manager, with no agreement protocol (ADR-0008 is for League Games).

**Social Games are stored apart from League Games.** `CONTEXT.md` keeps one word, Game, for both. A League Game belongs to a Stage and a Division, its Sides hold Teams, its Score follows the League's format and agreement rules, and every League query reads it. A Social Game has none of those: its sides are Players (or guests) for one round, its score is two numbers, and nothing ranks it. One table would make every League query filter Socials out and every column nullable.

## Considered

- **One-off Socials, as first specified.** The club's socials repeat weekly; a manager would create each by hand, and nothing would carry from one week to the next.
- **Club managers run Socials, with no new role.** The club's social organiser isn't always a Club manager, and a Club manager runs its members too.
- **The holder sets their Level, and a manager confirms it.** Two states for one number, and a limit would have to say which one it reads.
- **Sitting out in turns across rounds.** The owner: the numbers are cut to the courts, so everyone placed plays every round.

## Consequences

- **The roles migration (`ClubRolesPerKind`) changes `ClubRoles`' key** to Club, User and kind. Reversing it drops the Social managers, which the code before knew nothing of.
- **The web stops sending a holder's Level, and the API ignores one sent:** `CreatePlayerRequest` and `UpdatePlayerRequest` have no Level. Levels already set stay.
- **The League start's proposed ladder follows Rating once a Club manager gives Ratings** (ADR-0013's order): it says "Proposed by rating" then.
- **The privacy notice** lists who sets Level and Rating, and the Social manager role (ADR-0024). Replies, guests and what a Social manager sees join it when Socials are built.
- **#322** plans a Rating worked out from League results and scored Socials, which would reopen ADR-0007 again.
