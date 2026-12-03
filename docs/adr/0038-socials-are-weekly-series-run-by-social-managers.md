---
status: accepted
---

# Socials are weekly series, run by Social managers, with a draw per session

The V1 spec (#1) and the first #15 and #16 had a Social as a one-off: a date, a court count, first-come-first-served RSVPs and one set of Games. The owner described the club's real socials on 2026-12-02, in a grilling recorded on #15 and #16: they are weekly, the courts are decided as interest comes in, several kinds of draw are played, and someone other than the Club's managers may run them. This records the design agreed then. #15 and #16 hold the full plan and its acceptance criteria.

## Decision

**Who**
- **Social manager** is a third kind of Club role (`ClubRoles`, kind `SocialManager`), beside League manager (ADR-0034). A Club's managers give and take it, to someone with a Player in the Club. A Social manager runs the series they create or are given; a Club's managers run every series.
- **A person can hold League manager and Social manager at once.** `ClubRoles` holds one row per Club, User and kind. A Club manager holds that one role, which covers both: making someone a Club manager replaces their other rows, and taking it leaves none behind.
- **Until Socials exist, the role gives nothing:** it is given, taken and listed, and is no standing in the Club (no Manage, no 403 where an outsider gets 404). Since PR 2 it is standing (see the implementation notes).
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
- **The privacy notice** lists who sets Level and Rating, and the Social manager role (ADR-0024). Replies, guests and what a Social manager sees joined it with PR 3 (implementation notes).
- **#322** plans a Rating worked out from League results and scored Socials, which would reopen ADR-0007 again.

## Implementation notes

**Series and sessions (PR 2, 2026-12-03).** The API for a Social and its weeks, and the Social manager's standing. Replies, the list, limits and guests come in PR 3.

- **A week needs no row until it has something of its own.** `Socials` holds the series. `SocialSessions` (keyed by Social and date) holds a week only once it has its own times, courts, format, singles or note, is cancelled, or is opened. `Domain/SocialWeeks.cs` works out every week on read, from the Social, those rows, the Club's time zone and the clock: no background job, since nothing has to happen at a week's end except that the next one counts as open. The weeks run from the Social's first date to a year ahead (`Social.WeeksAhead`, 52), so the list of weeks to come has a total.
- **A week opens when the one before it ends**, at that week's end time where the Club is (ADR-0016). A cancelled week counts as ended, so the week after it opens when the last one played ends. The first week, with none before it, is open from the start. A manager can open any week to come early.
- **Once open, a week stays open until it starts.** Opening is worked out, so uncancelling a week, or changing the one before, could close a week again: every change to a Social or its weeks first records each week open by the clock as opened (`SocialSessions.OpenedAt`). PR 3's replies then never lose their week.
- **A change to the Social reaches every week not started yet, the open one too, except what a week changed for itself.** The weeks that have started keep what they had: before the Social changes, each is given all its settings, its round and Keep scores among them. A week's own settings are kept per setting, and only where they differ from the Social's, so a week set back to the Social's follows it again; the times go as a pair, and so do the format and its river start. *Why not "only the weeks not yet open":* a Social's first week is open as soon as it's created, so a fix made a minute later wouldn't reach it, and the open week is the one its manager is looking at. What changes under members who replied is PR 3's to show.
- **A week can change until it starts:** its settings, cancelling it and bringing it back, and opening it. After that, a 409 `session-started`. Once the Social has ended, nothing about it changes (409 `social-ended`).
- **No change starts a week.** A week's own start must still be to come (a 400 otherwise). A change to the Social's start that would put today's week in the past doesn't reach that week's settings: it keeps what it had, like the weeks started, but as a week still to start it follows the Social's round and Keep scores.
- **Every week to come lasts a round at least.** A week's own times are refused shorter than the Social's round, and a longer round is refused while a week to come that kept its own times would be shorter than it (a 400 naming that week), a cancelled one too, since it can come back.
- **Ending a Social** keeps the weeks that had started by then, and drops the rest, the open one too.
- **The weekday is fixed when a Social is created**, as a League's Type is: each week is a date on it, and a week's own settings are kept by date. To move the night, end the Social and create another.
- **Who runs it.** A Social manager creates Socials in the Club whose role they hold, and runs those they create or are given (`SocialManagers`, a Social and a User), while they hold the role: taking the role takes what they run, and giving it back gives it back. This differs from a League's assignment (ADR-0034), which needs no role, because a Social is given *to a Social manager* (#15): giving one to someone without the role is a 409 `not-a-social-manager`, and to a Club manager, who runs every Social, changes nothing.
- **The role is standing in the Club** (it gave none until now): a Social manager gets 403 where an outsider gets 404, `GET /clubs` lists the Club for them, and its Leagues list is empty for them. Who sees a Club's Socials: its members, its Social managers and its managers; anyone else with standing there, a League manager who left the Club say, gets 403. `GET /auth/me`'s `manages` still means Leagues; `managesSocials` and each Club's `canCreateSocials` say what they run, and since PR 4a the web shows Manage for either.

**Replies, the list, limits and guests (PR 3, 2026-12-03).** The API for a week's replies and its list. The screens come in PR 4, and the draw in PR 5.

- **A week's names are one table,** `SocialReplies`: a Player's reply (In, Maybe or Out), or a guest the manager added, each on the week's row in `SocialSessions` (made with the first name) and gone with it. *Why one table:* the list puts Players and guests in one order, and the manager moves, places and takes off either. A Player has one reply a week; a guest has no Player, a name and a Rating, and is always In.
- **The list is in reply order.** Each new answer takes the next position on the week, so a Player who drops out and replies In again goes to the end, and the rest keep their order; the same answer again (to tick or untick singles) keeps its place. Maybes are shown in reply order, never placed. Outs aren't listed; each Player's own reply, Out too, comes back to them (`yourPlayers`).
- **The manager reorders the list as the League start orders its ladder** (#7): up and down on the screen, then the Ins sent whole, refused with 409 `list-changed` if they differ from the list now. The Ins take the positions they held between them, in the new order, so the Maybes keep theirs and the next reply still goes to the end.
- **Places are worked out on read** (`Domain/SocialPlaces.cs`), from the week's courts and singles as they are, so they follow a change of courts up to the start. Doubles courts come first, four a court, as many as the list fills; singles only is two a court. With singles allowed, exactly two left over with a court free take it for singles if both ticked "Happy to play singles". Anyone else left over waits: one or three, or two without a free court or both ticks, so three Ins on a week of doubles all wait. A guest can't tick singles, so two left over with a guest among them wait. #16's "two of them ticked" is read as both of the two left over, since "they take turns with the others who ticked"; who plays singles in each round, from everyone who ticked, is the draw's (PR 5).
- **Replies are taken while a week is open, until it starts,** and so are the manager's changes to its list: a week not open yet is a 409 `session-not-open` (its manager opens it early first), a cancelled one `session-off`, and one started `session-started`. Once a week has started its list is the draw's to change (#16).
- **Limits refuse a new In or Maybe** from a Player they keep out: outside the Level range (`outside-levels`), no Level with a range (`no-level`), or the other gender (`other-gender`); a Player whose gender isn't set may reply, and the managers see it's unset. Out is always the Player's, and so is the answer they have: a Player the manager added past a limit stays In, may tick singles, and may drop out, but not come back by themselves. A change to the limits keeps the replies made.
- **A manager adding a member** skips the limits and puts them In at the end, as if they'd replied then; one In already stays put. **A guest** goes In at the end, with a Rating of 1 unless given one. **Taking someone off** deletes their reply, so a Player may reply again, at the end.
- **What members who replied see when things change:** no notifications (#22). A change to the week or the Social keeps the replies, and the places follow its courts and singles; a tick for singles is kept on a week that drops them, and counts again if they come back. A cancelled week shows as cancelled with its list, and brought back is as it was. The weeks an ended Social drops are deleted, with their replies and guests. A Player who leaves the Club keeps their replies, as a League keeps its Players; a manager takes them off.
- **Who sees what** (ADR-0024): whoever sees the Social sees each week's list by name, guests included. Those who run it, its Social managers and the Club's managers (not another Social's manager), also see each name's Level, gender and Rating, and whose gender isn't set on a one-gender Social, never an email. To add a member, a Social manager gets the Club's members not In that week by name; a Club manager gets their emails too, as for a League (#220).
- **Guests' names are kept with their week for 24 months, then forgotten** (`GuestName` set to null, shown as "Guest"). The daily retention job, `purge-inactive-accounts`, does it, after the accounts. *Why not a job of its own:* it is the same 24-month rule on the same daily run, and a new job needs its own cron entry in Terraform and a deploy.
- **Deleting an account** (`AccountDeletion`, #116): the Player's replies to weeks still to start go, so the next one waiting moves up, as a Substitute in a Game not yet played goes (#11); those to weeks started stay, as "Former player", as a Game they played does. It takes each Social's lock after the Leagues'; a reply, or a manager adding a Player, takes the Player's admission lock before the Social's, so neither slips a Former player onto a week to come.

**The Social managers' screens (PR 4a, 2026-12-03).** Manage, a Social's page, and a week's page with its list. The members' screens (the Socials tab, replying, Home's card) are PR 4b.

- **Manage is for anyone who runs Socials.** The web folds `managesSocials` into `manages`; a Club where the caller may create Socials lists those they run and "New social", and a Social manager alone sees no Leagues there.
- **Each move of the list is saved at once,** the whole order sent, as #330 planned: no "Save" to forget, and a list members read is never left half sorted. The move shows before it's saved (React's `useOptimistic`), and the playing and waiting places with it, by the API's rule mirrored on the web (`placesOf`, as `relegate` mirrors the close's moves). A list changed meanwhile is a `list-changed` refusal, and the page reloads with the list as it is. *Why not the League start's sort-then-confirm:* a start happens once, and nothing reads the ladder until it's confirmed; a week's list is live, and a manager may sort it a little at a time all week.
- **The mock API answers the screens' reads only.** Its writes stay refused (ADR-0033's #234 amendment): the screens' flows are tested against the real API.

**The members' screens (PR 4b, 2026-12-03).** A Socials tab, a Social's page and a week's page for members, where they reply, and Home's card for their next social.

- **The web reads each Social's next week, rather than the API adding replies to a Club's list.** A Player's place needs the week's list cut by its courts, which only the week's own read gives (`GET …/sessions/{date}`); `ClubSocial` would need that list worked out for every Social in the Club's list. A Club has a few Socials, so the tab and Home read them side by side. *The cost:* only each Social's next week is read, so a later week its manager opened early, and a Player answered, reaches Home's card once it's the next.
- **The tab is for all the member's Players at once,** as each week's `yourPlayers` is; Home's card, like the rest of Home, is the Acting Player's.
- **A reply is one tap:** In, Maybe and Out are a form's three submit buttons, and the singles tick goes with them, so it's saved with an answer; the same answer again keeps the place (PR 3).
- **A member's place is said as they'd count it:** "Waiting: 2nd" counts the line from its first, and the list members see numbers it the same way. In with a court free but too few to fill it is "You're in", since nobody is placed until four are in (PR 3).
