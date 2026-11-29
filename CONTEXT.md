# Tennis League and Social Games

Domain glossary for the app that organizes and plans league and social tennis games.

## Language

**Club**:
A tennis club running leagues and socials. Owns Leagues, Socials, and Players via membership. A Player becomes a member in one of these ways: they ask to join through the Club's **join link** and a Manager approves (until then the membership is pending, and a Manager may decline it); a Manager invites their User's email ahead of time, which lets that User's Players in without asking; or a Manager adds a Player by name and email, which lets in that User's other Players too, and adds no second Player for a name the User already holds (#224). On Manage the last two are one form, "Add someone", whose name is optional. The join link is one shared link per Club, that its Managers turn on, reset (the old link stops working) and turn off; it only lets someone ask (#222, ADR-0032). An invite is single-use: it is used up once it lets a Player in (#164). Once a User is in a Club (holds an approved member of it), every Player they add, or that asks, is a member of it at once; a request still waiting doesn't count. A Player a Manager adds joins that Manager's Club, and any other only by that Club's own invite for the email (#110). The app is informal, so this isn't guarded against. No email is sent: the Manage page calls this pre-approving an email address (#154). A Manager can remove a member, and a Player can leave by themselves; either way, coming back means asking again, through the link, unless a Manager lets their email in again (pre-approving it, or adding a Player for it), which lets in every Player that login holds, one who left included (#224). A Club's dates (a Stage's, a Game's Date played) are calendar dates in its time zone, `Europe/London` for now (ADR-0016).

**League**:
A Club competition combining a League Type (who plays) with a League Structure (how competition is organized), run by a Manager over a set duration as a sequence of Stages. Players get in by requesting to join (the Manager approves) or by the Manager adding them directly; each participant's join time is recorded. Before the League starts, the Manager can also take a participant out again; after the start, leaving is a Withdrawal. A League starts only when the Manager confirms it — the final approval gate. For `Divisional`, the app proposes the starting ladder ordered by Competitor Rating, ties broken by earliest join time, and the Manager may reorder it or leave Competitors out before confirming (ADR-0013). Starting opens Stage 1, in the Divisions the Manager sized, and makes every pair in a Division a Game. Competitors left out stay in the League without a place on the ladder. In a doubles League, Players still without a partner are removed, and may ask again. A League has started once its Stage 1 exists. After the start, a Team on the ladder is fixed: it can't be broken up and its Players can't be removed, since leaving is a Withdrawal. Anyone not on the ladder can still join, be paired and be removed, and waits for a place.

**Join Request**:
A Player asking to enter a League. It stays pending until the Manager approves or rejects it, and both can see its state. An approved request makes the Player a participant, with the request time as their join time. A decided request is kept, so a rejected Player sees the outcome, and a Player asks a League only once: after a rejection only a Manager can let them in, by adding them. A pending request can be taken back, which deletes it, so the Player may ask again. Waiting requests don't hold up a League's start: they are reserves, kept as they are, for the Manager to approve if more Players are needed (owner, 2026-11-21); approved after the start, a Player joins without a place on the ladder. Only a member of the League's Club can ask or be added. A Manager adding a Player directly creates no Join Request; if that Player had a request pending, the add approves it and they keep the request time. A Manager removing a participant deletes their approved request, so they may ask again; a rejected request stays.
In a doubles League the request may name a partner from the Club, by name: one request, the asker's, with no acceptance step, because the pair agree outside the app (#6). Approving it puts both in as a Team. The partner sees it and can take it back, as can the asker. A rejection stops only the asker: the partner never asked. A Player is in at most one waiting request per League, as asker or partner.

**Social**:
A one-off Club event on a fixed Date where RSVP'd Players are allocated into Games — informal, no standings or Relegation. Unlike a Stage's asynchronously arranged Games, a Social's Games all happen on its single Date.

**User**:
The authentication identity — owns login/session. A User doesn't need a Player profile (e.g. a Manager-only account) and may hold more than one Player (e.g. a parent managing their children's Players).

**Player**:
A tennis domain profile — name, gender, Level, Rating — participating in Clubs, Leagues, and Socials, used for ranking and league assignment. A Manager may create a Player with an email before its holder has ever logged in; the User who logs in with that email holds it — every Player created for that email. Level (1–5) is the club's informal grouping, informational only — nothing computes from it. A Player is held by exactly one User, and a User may hold several Players, until that User is deleted (#116, ADR-0024): their Players then become **Former players**, named "Former player", Gender and Level cleared, held by nobody, kept only where they played (ladder places, Teams, Games, Scores) so that nobody else's results change; a Player created for an email nobody has signed in with yet is held by that email's User, who simply hasn't arrived (there is no separate "unclaimed" state). Gender and Level may be unset. A Player may belong to more than one Club (many-to-many), though in practice this is infrequent — typically one, rarely more than two or three.

**Player Rating**:
A Player's overall skill/ranking number, entered and edited manually by a Manager — nothing computes it in v1 (deriving it from League Game history is a wanted future direction, deliberately deferred — ADR-0007). Defaults to 1 for a new Player, so no Player is ever unrated; consumers of Rating (Bracket seeding, Social pairing) break the resulting ties deterministically. Renamed from the original "Score" field on Player to avoid colliding with the per-game Score entity below — they are unrelated concepts that happened to share a name.
_Avoid_: Score (on Player specifically — reserved for the per-game result)

**Acting Player**:
The one of a User's Players they are currently acting as. A User holding several Players (a parent and their children) switches between them, and every Player-facing screen shows that Player's Leagues and Games. A User with no Player has no Acting Player.

**Game**:
Two sides playing a match on a Date — 1 Player per side for Singles, 2 per side otherwise (Doubles/Mixed/Foursomes). Court is an optional free-text label, not an entity (ADR-0006): on League Games the players arrange their court outside the app and may note it (e.g. "6 - astro"); on Social Games the Manager sets it so players know where to go. A Game belongs to either a League Stage (Divisional or Knockout) or a Social, never both — the same entity serves both contexts. Score is optional on a Game: League Games always record one (standings/Relegation depend on it), but Social Games often don't — some social events don't collect scores at all. A Game is either **played** or **unplayed**, and the distinction survives resolution: a result awarded by Walkover is not a played result.

**Side**:
One of the two parties in a Game: one Player in Singles, two otherwise. In Team-based Leagues a Side is a Team (or a Team with a Substitute standing in). In `Foursomes` a Side is two Players paired for that one Game only, either of whom may be a Substitute standing in (#11).
_Avoid_: Team (for a `Foursomes` pairing — it isn't one)

**Score**:
The recorded result of a single Game, when tracked: its Sets, the Date played, which Player submitted it, every later edit (who, when, from what to what), and — if the Game ended early — a Retirement. Its Date played falls between its Stage's first day and today, in the Club's time zone (not the Stage's last day: a Stage stays open past it until it closes, ADR-0016). A League Game's Score is entered by a Player who played the Game, and is editable by any of them until its Stage closes, and a Manager can override it, after the close too; the history names an override as the Manager's; the agreement protocol (see Reaction) is the target model, phased in later (ADR-0008). A Social Game's Score is final on submission, no protocol.

**Set**:
One set within a Game's Score: the games each side won, plus the tiebreak points when the set went to a tiebreak. A set won on a tiebreak is recorded as won by one game, 6–5 (or 9–8), with both sides' points; no other set has tiebreak points. Each League fixes its games per Set (usually 6 or 9, with the tiebreak played at one game short of that apiece — 5–5 or 8–8) and its Sets per Game (one, or best of three).

**Score Format**:
The three settings a League fixes at creation and every Score is validated against: games per Set, Sets per Game (one, or best of three), and whether a best-of-three Game may be decided by a Match Tiebreak.

**Match Tiebreak**:
A deciding Set played as a single first-to-10 tiebreak instead of a full Set, in a best-of-three League that allows it. Counts as one game wherever games are summed (games banked, games difference).

**Retirement**:
A Game that ended early — injury, rain, court time running out — recorded with the Sets as they stood and an explicitly declared winner. A played result, unlike a Walkover.

**Reaction**:
A vote cast on a submitted League Game Score by a Player who played that Game: approve, or dispute with an optional Comment and optionally a proposed corrected Score. Settlement rules (silence is abstention, majority of cast votes wins, ties Deadlock to the Manager's resolution queue) are ADR-0008; Social Games have no Reactions.

**Deadlock**:
A tied Reaction vote on a Score. Broken by a Player changing their vote, or resolved by the Manager — whose resolution queue gates Stage close (ADR-0008).

**Resolution Queue**:
A League's list of what awaits the Manager before the current Stage can close: Games with no Score, Standings ties the rules can't break, and (once voting ships) Deadlocks. A Stage cannot close while it is non-empty, and Players see that it is holding the Stage up (ADR-0008).
_Avoid_: To-do list (the Manager screen's label, not the concept)

**Walkover**:
A Manager resolution of an unplayed Game awarding the result to one side without play — used at Stage close or on a Withdrawal. Not built yet. It counts for nothing in Standings, like a Void: the Game wasn't played, so neither side gets a point in either Standings mode (owner, 2026-11-26, #214).

**Void**:
A Manager resolution cancelling an unplayed Game entirely — it counts for nothing in standings, and takes no Score. Shown as "not played". A Manager can undo it while the Stage is open. For now every unplayed Game is settled this way (owner, 2026-11-22); a Walkover counts the same in Standings (#214).

**Team**:
A League-scoped pairing of 1 or 2 Players (depending on League Type) who compete together for the life of the League — changing partner means a Withdrawal plus a fresh join, never an in-place re-pair. In a singles League each Player is a Team of one. In a doubles League a Player starts without a partner, and the Manager pairs two of them into a Team, or breaks a Team up (#6). Once the League has started, a Team on its ladder can't be broken up. Or two Players ask to join together, as a Team (see Join Request). A Team is not re-formed per Game. Not used by Socials (a Social's Games are assembled directly from RSVP'd Players each time, no persistent Team) or by `Foursomes` Leagues (see League Type) — a Team requires a fixed partner, which `Foursomes` doesn't have. (The app records each `Foursomes` Player as a Team of one, which holds their place and puts them on a Side; it is never a pairing. ADR-0036.) A Team has no Rating of its own — it's always derived from its Players' Ratings (average, for now), never independently tracked.
_Avoid_: Pair (use Team even for singles, to keep one term across League Types)

**Competitor**:
The unit that occupies one of a Division's slots and accrues the result Relegation acts on. A Team for most League Types; an individual Player for `Foursomes`, which has no fixed Team (see League Type).

**Substitute**:
A Player standing in for a Team's regular Player in one specific League Game — one-off, doesn't change Team membership going forward. Singles Teams included: the Substitute plays that Game as the whole side, and the result still counts to the regular Competitor. Any Player of the same Club is eligible. Nominating one creates a proposal the opposing side may reject within a configurable window; silence is acceptance. Substitution closes once a Score is submitted for the Game. League-only: not for Socials (no persistent Team at all). In `Foursomes` a Substitute stands in for one of the four Players for one Game (owner, 2026-11-27); a Player who leaves for good is replaced in their place by the Manager instead, which is the only way a new Player comes into a running `Foursomes` League (#14). How a Substitute's games count there is #11's to settle.

**League Structure**:
How a League organizes competition, orthogonal to League Type (who plays): `Divisional` (a ladder of Divisions of about the League's size, per-Stage Relegation — ADR-0013, ADR-0031) or `Knockout` (single-elimination Bracket, no Divisions or Relegation). A League has both a Structure and a Type — e.g. a `DoublesMen` League can be either `Divisional` or `Knockout`.

**Division**:
One rung of a `Divisional` League's ladder: a set of Competitors who play each other within a Stage. For Singles and Doubles Types it holds about the League's Division size in Teams (4 by default), and the Manager may make any Division a Team bigger or smaller at the start, so uneven numbers need no Bye. Everyone in a Division plays everyone else once per Stage (ADR-0031). For `Foursomes` a Division is exactly 4 individual Players (three rotation Games per Stage). Divisions are numbered from the top, Division 1 being the highest. Each Stage keeps its ladder as places numbered from the top, each with its Division (ADR-0030). Membership changes via two distinct mechanisms: end-of-Stage Relegation (routine) and Manager moves (exceptional — e.g. a Withdrawal). A Manager move takes a Competitor to the bottom of another Division mid-Stage, playing everyone there; its unplayed Games in the Division it leaves are dropped. A Competitor with a result that Stage can't move until the close, so no result is rewritten, and a Division keeps at least two Competitors (#10). Not used by `Knockout` Leagues — see Bracket (ADR-0013). A `Foursomes` ladder always holds a multiple of 4 Players: when the count doesn't fit, the Manager decides at League start who doesn't make the cut (usually after recruiting Players to fill the gap) — there is no Foursomes Bye.
_Avoid_: Group (used in early feature notes, but the club's own vocabulary is Division)

**Bracket**:
A `Knockout` League's fixed, single-elimination set of rounds — lose once and the Competitor is out. Size is fixed once, when the League starts, based on how many Competitors signed up (rounded up to fit, e.g. to the next power of two) — it doesn't change afterward. Slots beyond the number of real Competitors are filled with a Bye. Seeded by Competitor Rating so strong Competitors are spread apart in early rounds — for Team-based Types this means the average of its Players' individual Ratings (see Team).

**Bye**:
A slot in a `Knockout` Bracket that makes the numbers work: the Competitor drawing it advances to the next round without playing. A `Divisional` ladder has no Bye: Competitors that don't divide evenly join a Division instead (ADR-0031), and a `Foursomes` ladder holds a multiple of 4 (see Division).

**Stage**:
A time-boxed period (StartDate, EndDate) with a deadline for its Games to be completed. Both are calendar dates in the Club's time zone, and the deadline passes at the end of EndDate there (ADR-0016). Every League configures a Stage length at creation, a number of weeks or calendar months, whatever its Structure — a Stage is always the timeframe Players get to arrange and play their Games. For `Divisional` Leagues, a Stage is a relegation period (in practice usually a month) ending in Relegation. A League either auto-rolls — reaching EndDate triggers a close attempt, but the Stage stays open until nothing awaits the Manager's resolution; it then closes, Relegation runs, and the next Stage opens — or rolls manually, in which case the Stage stays open until the Manager closes it, likewise subject to an empty resolution queue. Scores remain editable by participating Players until the Stage actually closes. For `Knockout` Leagues, a Stage is one Bracket round — split into several Stages so players have time to arrange each round's Games before the next round starts. Either way, a Stage's Games are played asynchronously — opposing Competitors arrange their own match date within the Stage's window — rather than all happening on one fixed date (contrast Social).

**Default times**:
A Player's time for each weekday, any time or one window ("Mon–Fri 18:00–22:00"), on their profile and the same in every League. A day they pick in a League takes the time for its weekday unless they give it its own. Default times never make a day free: the Player still picks the days (owner, 2026-11-29). The app shows them as "Your usual week" (owner, 2026-11-29, #285).
_Avoid_: usual week as the term (once the API's, it said which weekdays a Player was free, which Default times don't)

**Availability**:
When a Player is free during a Stage, used to suggest a common date on which to arrange a Game against an opposing Competitor before the Stage's deadline. The Player picks the days they're free in each League: a day not picked isn't free. A picked day is at their **Default times** for its weekday, any time, or a time window of its own ("18:00–22:00") (owner, 2026-11-29). Once a Stage is held up past its deadline, its Games are late, so a Player picks from the next week only, never past the League's end (owner, 2026-11-29). A Game shows the days on which every Player in it is free, with the time window they all share (a day whose windows don't overlap isn't one), and any of them sets its agreed Date with a start time, the last change standing. Today this coordination happens manually over WhatsApp; Availability replaces that. Distinct from RSVP — it's not a sign-up queue, just a scheduling aid between two already-determined Competitors.

**Withdrawal**:
A Competitor leaving a League mid-season. A Player in it files a request in-app (one waits per Team), and can cancel it while it waits; nothing changes until the Manager accepts it. The Manager may also withdraw a Competitor directly. On acceptance the Competitor is marked Withdrawn: it stays whole and in its place until the close, its unplayed fixtures stay in the Manager resolution queue to be settled as not played (a Walkover would count the same), and those don't cost its opponents the Bonus point (owner, 2026-11-27). At the close it leaves the ladder, or a replacement the Manager names takes its place in the next Stage, required in `Foursomes` (#21). Settled results are never rewritten.

**Relegation**:
`Divisional`-only: the end-of-every-Stage movement, by Standings, of each Division's top Competitor up and bottom Competitor down to the adjacent Division. The top Division's winner and the bottom Division's loser stay put; in `Foursomes` the middle two Players stay too. Distinct from the ad-hoc Division movement triggered by a Competitor dropping out (see Division) — Relegation is routine, drop-out movement is exceptional. The Competitor moving up starts at the bottom of the Division above, the one moving down at the top of the Division below, so every Division keeps its size; Teams the Manager adds at close start at the bottom of the bottom Division. Closing a League's last Stage moves nobody: the League has ended. `Knockout` Leagues have no Relegation — a losing Competitor is simply eliminated from the Bracket.

**Standings**:
A Division's ranking within a Stage, computed from its Games' results, in the League's **Standings mode**, which a Divisional League of Teams sets at creation and can't change (#214, ADR-0035). **Standard:** matches won, then games difference, then head-to-head, then the Manager's decision. **Bonus points:** points, 1 for a match won, 1 for a match played and 1 more for playing every one of the Competitor's Games in the Division that Stage, then the same tie-breaks. Head-to-head is the result of the Game the tied Competitors already played, never an extra one; among three or more, their wins in the Games between them, again for any still tied. For `Foursomes`, always: games banked; a tie the Players settle themselves (a coin toss or otherwise) and say who goes up and who down when they submit the scores (#14). Played means the Game has a Score; a Retirement counts as played for both sides. A Game that isn't played, a Void or a Walkover, counts for nothing for either side, and keeps both from the bonus point (owner, 2026-11-26). A Set's games count as recorded, a Match Tiebreak as one game, and a Retirement's as they stood. An unresolved tie holds the Stage's close like any other unresolved result, but only where it decides who moves: first place in any Division but the top, last place in any but the bottom.

**League Type**:
The player composition a League runs: `SinglesMen`, `SinglesWomen`, `SinglesMixed`, `DoublesMen`, `DoublesWomen`, `DoublesMix`, `Foursomes`. Independent of League Structure (see above), with one exception: `Foursomes` is `Divisional`-only — its Division-of-4 partner rotation has no meaning in a single-elimination Bracket, so a `Foursomes` `Knockout` League is invalid. In `SinglesMen`/`SinglesWomen`/`SinglesMixed`/`DoublesMen`/`DoublesWomen`/`DoublesMix`, Competitors are fixed Teams. `Foursomes` is structurally different: within a `Divisional` League, a Division is 4 individual Players (no Team) who rotate doubles partners across the Stage — with 4 players, exactly 3 Games are needed for every player to partner with every other player once. Each Player banks the games their side won in each of their 3 Games, and the summed total ranks them within the Division; Relegation then promotes/demotes the top/bottom individual Player rather than a Team.

**Admin**:
The top permissions role, held by a User — not a separate entity. An Admin creates Clubs, makes Users managers of Clubs, and makes other Admins. An Admin manages every Club. The first Admin is named in the deployment's configuration (ADR-0022), and the last Admin can't be demoted, so the system is never admin-less.

**Manager**:
A permissions role a User holds in a Club (a **Club manager**), granted by an Admin for that Club, in one Club or several — not a separate entity. A Manager runs the Club: its members, invites and join link, and every League in it (Socials when they exist), and says who else runs a League. It stays until removed, even when their last Player leaves the Club. A Manager will usually also hold a Player profile, but the role is the User's and doesn't require one (ADR-0034).

**League manager**:
Someone who runs a League, which a Club can have as well as its Manager (#220, ADR-0034). Either an **assignment** to one League, which lets them run that League fully (its Join Requests, Teams, Stages and Scores) and nothing else in the Club, or the **League manager role** in a Club, whose holder creates Leagues there and runs those they create. A Manager of the Club grants both, to anyone with a Player in it. A League with no manager of its own is run by its Club's Managers. Its Players see a League manager's name, never an email.

**RSVP**:
A Player signalling they want to play in a specific Social. Ordered first-come-first-served; allocation into Games is capped by the number of courts the manager makes available for that date (4 Players per court). Renamed from the model's original "Vote" — no voting/choosing is involved, it's a sign-up queue.
_Avoid_: Vote
