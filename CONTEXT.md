# Tennis League and Social Games

Domain glossary for the app that organizes and plans league and social tennis games.

## Language

**Club**:
A tennis club running leagues and socials. Owns Leagues, Socials, Courts, and Players via membership. A Player becomes a member in one of three ways: they ask through the Club's **Join link** and a Manager approves (until then the membership is pending); their User has an **Invite** to it; or a Manager adds a Player by name and email. Once a User holds an approved member of a Club, every Player they add, or that asks, is a member of it at once. A member can leave, or be removed; either way, coming back means asking again, unless a Manager lets their email in again. A Player no longer in the Club keeps their Team's place, Games and Scores in its Leagues, and nothing withdraws by itself, but sees nothing of those Leagues until they're back: its managers withdraw the Team or swap in a new partner. A Club's dates (a Stage's, a Game's Date played) are calendar dates in its time zone, `Europe/London` for now (ADR-0016).

**Join link**:
The one shared link with which a Player asks to join a Club. Its Managers turn it on, reset it (the old one stops working) and turn it off. It only lets someone ask.

**Invite**:
An email address a Manager has let into a Club ahead of time, so that User's Players are in without asking. Single-use: it's used up once it lets a Player in. No email is sent: the Manage page calls it pre-approving an email address.

**Court**:
One of a Club's courts, listed by its Managers and Admins: a number unique in the Club, a surface (Astro or Acrylic), and whether it has lights. It reads "Court 6 · Astro · Lights". A Manager **closes** it for whole days while it can't be played on: from a first day, until a last day or until further notice. A closure is a heads-up for the managers of the Club's Socials, never a rule: a closed court can still be picked and played on, and members don't see closures. Another Social with the same court at the same time is a heads-up too. A court is never deleted: one gone for good is closed until further notice, so past sessions still show it. League Games have none: their court is a free-text note (see Game).
_Avoid_: court name (a court is said by its number); disabled court (a court is closed, for some days)

**League**:
A Club competition combining a League Type (who plays) with a League Structure (how competition is organized), run by a Manager over a set duration as a sequence of Stages. Players get in by requesting to join (the Manager approves) or by the Manager adding them directly; each participant's join time is recorded. Before the League starts, the Manager can also take a participant out again; after the start, leaving is a Withdrawal. A League starts only when the Manager confirms it — the final approval gate. For `Divisional`, the app proposes the starting ladder ordered by the Rating its Club's draws go by (see Player Rating), ties broken by earliest join time, and the Manager may reorder it or leave Competitors out before confirming. Starting opens Stage 1, in the Divisions the Manager sized, and makes every pair in a Division a Game. Competitors left out stay in the League without a place on the ladder. In a doubles League, Players still without a partner are removed, and may ask again. A League has started once its Stage 1 exists. After the start, a Team on the ladder is fixed: it can't be broken up and its Players can't be removed, since leaving is a Withdrawal. Anyone not on the ladder can still join, be paired and be removed, and waits for a place.

**Join Request**:
A Player asking to enter a League, for its Manager to approve or reject. Only a member of its Club can ask. In a doubles League it may name a partner, who agrees outside the app: approving it brings both in as a Team. While it waits, either can take it back. Once decided it's kept, so a rejected Player sees the outcome and can't ask again, though the Manager can still add them. Requests still waiting when the League starts are its reserves. A Manager adding a Player directly makes no Join Request.
The rules: `AskToJoinLeague.cs`, `LeagueEntry.cs` and `AddLeagueParticipant.cs` in `Features/Leagues/`.

**Social**:
A Club's weekly series of informal sessions, run by a Social manager, with no Standings or Relegation. Its settings are its weekday and times, its Courts in order (the first is the top court), how games are drawn, whether singles is played, who may come, and whether it keeps scores. It runs until its manager ends it.
An **invitation-only** Social is for the members its managers invite, one list for the series, whatever its other limits. Only they, its managers, the Club's managers and Admins can open it. Its scored games still count in the Club's statistics, which name no Social or guest.
Each **session** is one week's date. It follows the series' settings except what it changed for itself, and can be cancelled and brought back. It **opens** for replies when the one before it ends, or when its manager opens it, until it starts (see RSVP). Its **list** is the Ins in reply order, guests included, which its manager may reorder, add to and take from. Its **places** are cut from the top of the list by its courts; the rest wait. The **Draw** puts those with a place into Social Games, which have no Team and no Substitute.
The rules: `Domain/Social.cs` (the settings, and who's kept out), `SocialWeeks.cs` (the sessions) and `SocialPlaces.cs` (the places).
_Avoid_: Event (for the series), Social night

**Follow**:
What a member does, for each of their Players, to say they want a Social or a coaching session, whichever week. Saying **In** or **Maybe** follows it, an invitation to a Social does, and so does its Follow button. Only an unfollow stops it, never an Out or no reply, and it's remembered: from then on only the button follows again. It goes with the Player's membership. A Social's followers hear that a new week is open, and whoever runs a Social or the coaching sees which followers haven't answered a week that it's for them to answer (**No reply**). For an invitation-only Social that's everyone invited, following or not. A new Social is announced once to every member it's for, unless it's invitation only, and a call for players goes to them all too: neither to whoever has unfollowed.
_Avoid_: Subscribe, Mute

**Challenge**:
A game a Player asks others of their Club to, outside any League or Social: singles, or doubles with who's on which side. Everyone in it is a member of the Club, never a guest. It's **on** once all of them have said yes, whoever holds two of them answering for both. One no ends it, and so does its date passing with an answer missing. Any of its Players may move it or cancel it, until its date has passed or it has a score. Whoever makes it picks how it's scored: sets, as a League's formats, or the games each side won, as a Social's. They pick its kind too, which the others see before they answer: **Counts**, toward its Players' Ratings, or **Friendly**, which doesn't, or **Private**, which only its Players ever see. The Club's managers decide whether new ones can be Counts, and those already made stay so if they switch it off. Once approved, the score of a Counts or a Friendly one is in the Club's stats and on a list for its managers.
From its date, any of its Players enters the score. It counts for nothing until it's **approved**: a Player on the other side confirms it, or 3 days go by with no answer. The other side can put in what they have instead, which **queries** it: from then on each side's version asks the other, and only a yes approves one. No manager settles it, and an approved score is final. A League's score differs: it counts at once.
The rules: `Domain/Challenge.cs`, `Domain/ChallengeScore.cs` and `Features/Challenges/`.
_Avoid_: Private game (only one of its kinds), Match

**Coaching**:
A Club's weekly timetable of coaching sessions, and its **coaches**: a name, a contact email and a few words, for the Club's members to see. A **coaching session** has a name, who it's for (adults or juniors), a weekday and times and, if its manager sets them, a number of places, a note and a range of Levels. One with a range is there only for members with a Player at one of those Levels. A member replies In, Maybe or Out for a Player, to one week at a time. Only an In takes a place, and there's no waiting list. Its manager can turn replies off, so it's there only to read, and can call a week off. Members see how many are in, and their own Players' replies. Only those who run the coaching see who.
The rules: `ReplyToCoachingWeek.cs`, `CoachingTimetable.cs` and `GetMemberCoaching.cs` in `Features/Coaching/`.
_Avoid_: Lesson, Class; Social session (a Social's)

**Draw**:
A session's Social Games: who plays with and against whom, on which court, Round by Round, in the series' draw format: every Round re-mixed, neighbouring courts, or "up and down the river". Its manager makes it from the places while the session is open, until it starts, and may make it again. Each name placed holds a **place** in it, the same in every round: someone leaving leaves theirs empty until its manager gives it to someone waiting. Its manager may also swap two places in a round, until the session ends. Once made, the draw says who plays, not the list's places. It's **out of date** once a draw made now would differ. Where the series keeps scores, each of its Games takes one (see Score), and a round with a score keeps who played it. Up and down the river draws round 1 only: each next round follows from the scores of the one before, winners up a court and losers down, each pair split; a Game played otherwise can be added.
_Avoid_: Bracket (a Knockout League's)

**Round**:
One turn of a session's Draw: a Social Game on each court at the same time, for the series' round length. A `Knockout` League's rounds are Stages (see Bracket).

**User**:
The authentication identity — owns login/session. A User doesn't need a Player profile (e.g. a Manager-only account) and may hold more than one Player (e.g. a parent managing their children's Players).

**Notification**:
A message telling Users that something happened which concerns them, so they needn't open the app to find out (ADR-0040). It goes to Users, never to Players: those holding the Players it concerns, or those who run the Club, League or Social it waits on, each once, and never the User whose action raised it. In the app a User sees their own for 30 days, but only while each still holds: not once the Game's date has moved on, the request is answered, or the week is over, say. Later news of the same thing replaces the one before, and each is **unread** until they've seen it. A User may turn their notifications off, all of them or one **group** (Games, Socials, Clubs and leagues, For managers), and unfollowing a Social stops news of its weeks opening and calls for players (see Follow). A sign-in link isn't a Notification, so no switch stops it. The kinds built so far are the records in `Notifications/`.
_Avoid_: Alert, Message (for the app's own words to a member on a screen)

**Player**:
A tennis domain profile: name, gender, and a Level and two Ratings in each of their Clubs. A Player is held by exactly one User, and a User may hold several Players; one a Manager creates with an email is held by whoever logs in with it, before they ever have. Gender and a Club's Level may be unset. A Player may belong to more than one Club, though in practice rarely.
Two kinds of Player have no User. A **Former player** is one whose User was deleted (ADR-0024): named "Former player", Gender cleared, out of every Club, kept only where they played so that nobody else's results change. An **unclaimed Player** is made by a Club's Past results: it keeps its real name, and is in that Club only for its Ratings, not as a member. It can't be put in a League or a Social, and only the Club's managers and Admins see it. Giving it an email makes it that User's and a member. Linking it to a member instead, for someone in the Club under another name, moves its past games to them and removes it.

**Level**:
A Club's grouping of a Player, 1 to 5, 5 the strongest, given by that Club's managers, never by the holder, who sees it on Profiles. The Club's other members see it when they pick whom to challenge. Each Club gives its own. It goes with the Player's membership: one who leaves and comes back starts without one. It limits who may come to that Club's Socials, and who sees and may reply to its Coaching (a Player with no Level there is outside a Level range), and breaks ties between equal Ratings in their draws. The Rating starts at the Level, and a change to it later leaves the Rating alone (see Player Rating).

**Player Rating**:
A Player's two skill numbers in a Club, a **doubles Rating** and a **singles Rating**. They're worked out from results, never typed by anyone, and never shown to someone just because they hold that Player. Each Club rates its own members, and the Ratings go with the membership, as the Level does. A Level says only where a Player starts: once they have results of either kind, those move the Ratings and a Level change doesn't. Each Rating counts its own kind of game more than the other kind.
A Club's draws and proposed ladders go by Level until its managers switch them to the Ratings. A singles League then goes by the singles one, and a doubles League, Foursomes and a Social by the doubles one. Anything that orders by Rating breaks ties deterministically. A Rating from few results of its own kind is marked **Provisional**, since the starting Level still weighs on it (`web/src/words/club-ratings.ts`).
How they're worked out: `Domain/RatingReplay.cs` and `Glicko.cs`, run by `Jobs/WorkOutRatingsJob.cs`. Which one counts: `Membership/ClubRatings.cs`.
_Avoid_: Score (on Player specifically — reserved for the per-game result)

**Social rating**:
A Player's number in one Social, worked out alongside the Player Rating from that Social's own doubles games alone, those in its Past results included, each in full, by the same rules. Its singles games count only toward the Player Ratings. It never moves those, starts from the Level on the same scale, and goes with the membership. While the Social keeps scores, those who run it see it. Members don't, their own included, unless its managers choose to show it: then everyone who sees the Social's lists does. A Player with no doubles game there yet has none, nor has a guest. Its managers can switch the Social's draws to it: a Player with enough games there (`Domain/SocialRating.cs`) is then drawn by it, and anyone else as the Club counts them (see Player Rating).
_Avoid_: Social score, Social ranking

**Past results**:
A Club's games from before it used the app, which its Ratings count: an Admin uploads the Club's own spreadsheet, looks over what was read and what was refused, and saves it. A name two of the Club's Players share is the Admin's to pick, and a name no one has is either given to one of the Club's Players or makes an **unclaimed Player**, with a Level if the Admin gives one. The next file for the same destination starts from those choices, and asks again about a name someone else has since. An Admin chooses club ratings only or one Social. Each holds its own preview and saved file. Replacing or removing a file keeps players claimed by a member or needed by another file. Deleting a Social removes its files too. A Social file counts in that Social’s stats and overall club stats by the dates played. Only matched players with accounts appear by name. No fixture, week or draw is created. PastResultsOverlap checks other files and scored Social games for the same date, sides and score.

A Social file keeps the player choices made when saved. Club files also match unbound names to a single member of that name when ratings run. Each file’s choices stay separate. Each past game counts once at full weight for the club rating, a level score as half a win each. The doubles games in a Social’s file count towards that Social’s rating too; a club file’s never do.

_Avoid_: import, history (for a Club's earlier results)

**Acting Player**:
The one of a User's Players they are currently acting as. A User holding several Players (a parent and their children) switches between them, and every Player-facing screen shows that Player's Leagues and Games. A User with no Player has no Acting Player.

**Game**:
Two sides playing a match on a Date — 1 Player per side for Singles, 2 per side otherwise (Doubles/Mixed/Foursomes). On League Games, Court is an optional free-text label, not an entity: the players arrange their court outside the app and may note it (e.g. "6 - astro"). The app books no court and shows no availability: no booking system with an API for it has been found (ClubSpark's public APIs cover rankings and courses, not bookings). On Social Games the draw numbers a session's courts from 1 (court 1 the strongest, a singles court after the doubles), and its court N is the Nth Court the session plays on, in the order picked, said by its number at the Club, "Court 6". A Game belongs to either a League Stage (Divisional or Knockout) or a Social, never both, and the two kinds are stored apart. Score is optional on a Game: League Games always record one (standings/Relegation depend on it), but Social Games often don't — some social events don't collect scores at all. A Game is either **played** or **unplayed**, and the distinction survives resolution: a result awarded by Walkover is not a played result.

**Side**:
One of the two parties in a Game: one Player in Singles, two otherwise. In Team-based Leagues a Side is a Team (or a Team with a Substitute standing in). In `Foursomes` a Side is two Players paired for that one Game only, either of whom may be a Substitute standing in.
_Avoid_: Team (for a `Foursomes` pairing — it isn't one)

**Score**:
The recorded result of a single Game, when tracked: its Sets, the Date played, which Player submitted it, every later edit (who, when, from what to what), and — if the Game ended early — a Retirement. Its Date played falls between its Stage's first day and today, in the Club's time zone (not the Stage's last day: a Stage stays open past it until it closes, ADR-0016). A League Game's Score is entered by a Player who played the Game, and is editable by any of them until its Stage closes, and a Manager can override it, after the close too; the history names an override as the Manager's. A League may ask the other side to confirm it (see Confirming a Score). A Social Game's score, where its series keeps scores, is the games each side won ("6–4"): entered by anyone in the Game or the session's manager, during or after the session, final on submission and correctable, with no confirming. A guest has no account, so the others in their Game, or the manager, enter it. It may be level, except in up and down the river, where the winners go up a court: a tie is settled on court first.

**Set**:
One set within a Game's Score: the games each side won, plus the tiebreak points when the set went to a tiebreak. A set won on a tiebreak is recorded as won by one game, 6–5 (or 9–8), with both sides' points; no other set has tiebreak points. Each League fixes its games per Set (usually 6 or 9, with the tiebreak played at one game short of that apiece — 5–5 or 8–8) and its Sets per Game (one, or best of three).

**Score Format**:
The three settings a League fixes at creation and every Score is validated against: games per Set, Sets per Game (one, or best of three), and whether a best-of-three Game may be decided by a Match Tiebreak.

**Match Tiebreak**:
A deciding Set played as a single first-to-10 tiebreak instead of a full Set, in a best-of-three League that allows it. Counts as one game wherever games are summed (games banked, games difference).

**Retirement**:
A Game that ended early — injury, rain, court time running out — recorded with the Sets as they stood and an explicitly declared winner. A played result, unlike a Walkover.

**Confirming a Score**:
Off unless the League's Manager turns it on. A Score a Player enters or changes counts at once, and the other side is asked about it: one Player who played on that side confirms it, or queries it with the Score they have and an optional note. A Substitute answers in place of the Player they replaced. With no answer in 3 days the Score stands. A queried Score goes on counting until the side that entered it accepts the other's or changes theirs, which asks afresh, or a Manager settles it. A Score a Manager records or overrides needs no confirming. Nothing is asked once the Stage has closed, and Social Games have none of this.
_Avoid_: reaction, vote, dispute, approval

**Resolution Queue**:
A League's list of what awaits the Manager before the current Stage can close: Games with no Score, Standings ties the rules can't break, and queried Scores. A Manager cannot close the Stage while it is non-empty (an automatic close lets a queried Score stand as entered), and Players see that it is holding the Stage up.
_Avoid_: To-do list (the Manager screen's label, not the concept)

**Walkover**:
A Manager resolution of an unplayed Game awarding the result to one side without play — used at Stage close or on a Withdrawal. Not built yet. It counts for nothing in Standings, like a Void: the Game wasn't played, so neither side gets a point in either Standings mode.

**Void**:
A Manager resolution cancelling an unplayed Game entirely — it counts for nothing in standings, and takes no Score. Shown as "not played". A Manager can undo it while the Stage is open. For now every unplayed Game is settled this way; a Walkover counts the same in Standings.

**Team**:
A League-scoped pairing of 1 or 2 Players (depending on League Type) who compete together for the life of the League — when one Player of a running doubles Team leaves and the other stays, the Manager can swap in a new partner, and it's still the same Team: its place, results and Standings stay, and Games already scored keep who played them. In a singles League each Player is a Team of one. In a doubles League a Player starts without a partner, and the Manager pairs two of them into a Team, or breaks a Team up. Once the League has started, a Team on its ladder can't be broken up. Or two Players ask to join together, as a Team (see Join Request). A Team is not re-formed per Game. Not used by Socials (a Social's Games are assembled directly from RSVP'd Players each time, no persistent Team) or by `Foursomes` Leagues (see League Type) — a Team requires a fixed partner, which `Foursomes` doesn't have. (The app records each `Foursomes` Player as a Team of one, which holds their place and puts them on a Side; it is never a pairing.) A Team has no Rating of its own — it's always derived from its Players' Ratings (average, for now), never independently tracked.
_Avoid_: Pair (use Team even for singles, to keep one term across League Types)

**Competitor**:
The unit that occupies one of a Division's slots and accrues the result Relegation acts on. A Team for most League Types; an individual Player for `Foursomes`, which has no fixed Team (see League Type).

**Substitute**:
A Player standing in for a Team's regular Player in one League Game: one-off, so the Team is unchanged for every other. Any member of the League's Club may, in the League or not, who isn't already in that Game. A regular on that Side or the League's Manager names them, and it stands at once: they agree outside the app. A League can turn Substitutes off.
**Who plays** a Game is one rule everywhere: the Teams' members, minus anyone replaced, plus Substitutes. It decides who enters its Score, who arranges it and whose free days count. The result counts to the Team, or in `Foursomes` to the Player replaced, never to the Substitute. A Substitute from outside the League sees that one Game, not its ladder. Entering the Score records who played. A `Foursomes` Player who leaves for good isn't a Substitute's to cover: the Manager puts a new Player in their place.
The app says "sub" to members; code and API keep "Substitute".
The rules: `Features/Games/Substitutions.cs` (who may name one, and when) and `Domain/GameLineup.cs` (who plays).

**League Structure**:
How a League organizes competition, orthogonal to League Type (who plays): `Divisional` (a ladder of Divisions of about the League's size, per-Stage Relegation) or `Knockout` (single-elimination Bracket, no Divisions or Relegation). `Knockout` isn't built yet: such a League can be created, but not started. A League has both a Structure and a Type — e.g. a `DoublesMen` League can be either `Divisional` or `Knockout`.

**Ladder**:
A `Divisional` League's Competitors in order for one Stage, the strongest at the top, cut into Divisions. A Competitor without a place on it is in the League but plays no Games that Stage. Relegation, Withdrawals and the Teams a Manager adds at the close make the next Stage's; a Manager's move changes this one's.
_Avoid_: Standings (a Division's results within a Stage)

**Division**:
One rung of a `Divisional` League's Ladder: a set of Competitors who play each other within a Stage. Division 1 is the highest. Of Teams it holds about the League's Division size, each playing every other once, and the Manager may make any a Team bigger or smaller at the start, so uneven numbers need no Bye. In `Foursomes` it's always exactly 4 Players, who play three Games, each partnering every other once, so the Manager decides at the start who's left out. Who's in it changes in two separate ways: Relegation at every Stage's close (routine), and a Manager's move during a Stage (exceptional, after a Withdrawal say). A move never touches a result already played. A `Knockout` League has none (see Bracket).
The rules: `Domain/LeagueFormat.cs` (sizes) and `Features/Leagues/MoveTeam.cs` (a Manager's move).
_Avoid_: Group (used in early feature notes, but the club's own vocabulary is Division)

**Bracket**:
Not built yet. A `Knockout` League's fixed, single-elimination set of rounds — lose once and the Competitor is out. Size is fixed once, when the League starts, based on how many Competitors signed up (rounded up to fit, e.g. to the next power of two) — it doesn't change afterward. Slots beyond the number of real Competitors are filled with a Bye. Seeded by Competitor Rating so strong Competitors are spread apart in early rounds — for Team-based Types this means the average of its Players' individual Ratings (see Team).

**Bye**:
A slot in a `Knockout` Bracket that makes the numbers work: the Competitor drawing it advances to the next round without playing. A `Divisional` ladder has no Bye: Competitors that don't divide evenly join a Division instead, and a `Foursomes` ladder holds a multiple of 4 (see Division).

**Stage**:
A time-boxed period (StartDate, EndDate) with a deadline for its Games to be completed. Both are calendar dates in the Club's time zone, and the deadline passes at the end of EndDate there (ADR-0016). Every League configures a Stage length at creation, a number of weeks or calendar months, whatever its Structure — a Stage is always the timeframe Players get to arrange and play their Games. For `Divisional` Leagues, a Stage is a relegation period (in practice usually a month) ending in Relegation. A League either auto-rolls — reaching EndDate triggers a close attempt, but the Stage stays open until nothing awaits the Manager's resolution; it then closes, Relegation runs, and the next Stage opens — or rolls manually, in which case the Stage stays open until the Manager closes it, likewise subject to an empty resolution queue. Scores remain editable by participating Players until the Stage actually closes. For `Knockout` Leagues, a Stage is one Bracket round — split into several Stages so players have time to arrange each round's Games before the next round starts. Either way, a Stage's Games are played asynchronously — opposing Competitors arrange their own match date within the Stage's window — rather than all happening on one fixed date (contrast Social).

**Default times**:
A Player's time for each weekday, any time or one window ("Mon–Fri 18:00–22:00"), on their profile and the same in every League. A day they pick in a League takes the time for its weekday unless they give it its own. Default times never make a day free: the Player still picks the days. The app shows them as "Your usual week".
_Avoid_: usual week as the term (once the API's, it said which weekdays a Player was free, which Default times don't)

**Availability**:
When a Player is free during a Stage, used to suggest a common date on which to arrange a Game against an opposing Competitor before the Stage's deadline. The Player picks the days they're free in each League: a day not picked isn't free. A picked day is at their **Default times** for its weekday, any time, or a time window of its own ("18:00–22:00"). Once a Stage is held up past its deadline, its Games are late, so a Player picks from the next week only, never past the League's end. A Game shows the days on which every Player in it is free, with the time window they all share (a day whose windows don't overlap isn't one), and any of them sets its agreed Date with a start time, the last change standing. Distinct from RSVP — it's not a sign-up queue, just a scheduling aid between two already-determined Competitors.

**Withdrawal**:
A Competitor leaving a League mid-season. A Player in it asks and the Manager accepts, or the Manager withdraws it directly. It keeps its place until the Stage's close, so results already played stand. Its Games still to play go to the Manager to mark not played, which doesn't cost its opponents the Bonus point for playing every Game, and nobody arranges them any more. At the close it leaves the ladder, or a replacement the Manager names takes its place, which `Foursomes` requires.
**A doubles partner leaving** is different when the other stays: the Manager withdraws the Team, swaps in a new partner now, or swaps one in at the close, with Substitutes meanwhile. It's the same Team, with its place and results, and the Games they played still name the Player who left.
The rules: `DecideWithdrawal.cs`, `SwapPartner.cs`, `PartnerLeavesAtClose.cs` and `StageClose.cs` in `Features/Leagues/`.

**Relegation**:
`Divisional`-only: the end-of-every-Stage movement, by Standings, of each Division's top Competitor up and bottom Competitor down to the adjacent Division. The top Division's winner and the bottom Division's loser stay put; in `Foursomes` the middle two Players stay too. Distinct from the ad-hoc Division movement triggered by a Competitor dropping out (see Division) — Relegation is routine, drop-out movement is exceptional. The Competitor moving up starts at the bottom of the Division above, the one moving down at the top of the Division below, so every Division keeps its size; Teams the Manager adds at close start at the bottom of the bottom Division. Closing a League's last Stage moves nobody: the League has ended. `Knockout` Leagues have no Relegation — a losing Competitor is simply eliminated from the Bracket.

**Standings**:
A Division's ranking within a Stage, worked out from its Games' results in the League's **Standings mode**, which is set when the League is created and can't change. **Standard** goes by matches won. **Bonus points** goes by points for a win, for playing, and for playing every Game. Either way ties go to games difference, then head-to-head, then the Manager. `Foursomes` always goes by games banked, and the Players settle a tie that decides a move themselves. Played means the Game has a Score, a Retirement included: a Void or a Walkover counts for nothing for either side. An unresolved tie holds the Stage's close only where it decides who moves.
The rules: `Domain/Standings.cs` and `TieMark.cs`.

**League Type**:
The player composition a League runs: `SinglesMen`, `SinglesWomen`, `SinglesMixed`, `DoublesMen`, `DoublesWomen`, `DoublesMix`, `Foursomes`. Independent of League Structure (see above), with one exception: `Foursomes` is `Divisional`-only — its Division-of-4 partner rotation has no meaning in a single-elimination Bracket, so a `Foursomes` `Knockout` League is invalid. In `SinglesMen`/`SinglesWomen`/`SinglesMixed`/`DoublesMen`/`DoublesWomen`/`DoublesMix`, Competitors are fixed Teams. `Foursomes` is structurally different: within a `Divisional` League, a Division is 4 individual Players (no Team) who rotate doubles partners across the Stage — with 4 players, exactly 3 Games are needed for every player to partner with every other player once. Each Player banks the games their side won in each of their 3 Games, and the summed total ranks them within the Division; Relegation then promotes/demotes the top/bottom individual Player rather than a Team.

**Admin**:
The top permissions role, held by a User — not a separate entity. An Admin creates Clubs, makes Users managers of Clubs, and makes other Admins. An Admin manages every Club. Only an Admin can permanently delete a League or Social, including its games, results and related in-app updates. Its games drop out of the next ratings calculation. Ending a Social keeps past play. The first Admin is named in the deployment's configuration (ADR-0003), and the last Admin can't be demoted, so the system is never admin-less.

**Manager**:
A permissions role a User holds in a Club (a **Club manager**), granted by an Admin for that Club, in one Club or several — not a separate entity. A Manager runs the Club: its members, invites and join link, their Levels, its switch to the Rating worked out from results, whether its Challenges can count toward them, its coaching, and every League and Social in it, and says who else runs a League, a Social or the coaching. It stays until removed, even when their last Player leaves the Club. A Manager will usually also hold a Player profile, but the role is the User's and doesn't require one (ADR-0003). It covers the other three roles, so a Club manager holds no other role in that Club.

**League manager**:
A Club role whose holder creates Leagues there and runs those they create or are given, which a Club can have as well as its Manager (ADR-0003). Each League given to them is an **assignment**, which lets them run that League fully (its Join Requests, Teams, Stages and Scores) while they hold the role: taking the role takes every League they run in that Club, and giving it back gives them back. A Manager of the Club grants the role, to anyone with a Player in it, and may take it; giving someone a League gives them the role too, if they don't hold it. A League can have several managers, so one can stand in when another is away: its own League managers give it to another of the Club's League managers, and take it from the others, never from themselves; only a Manager of the Club gives the role. A League with no manager of its own is run by its Club's Managers. Its Players see a League manager's name, never an email.

**Social manager**:
A Club role whose holder runs that Club's Socials: the series they create or are given. A Manager of the Club grants it, to anyone with a Player in it, and may take it. It can be held beside the League manager role. They run what they created or were given while they hold the role: taking it takes those, and giving it back gives them back. A Social can have several, so one can stand in when another is away: its own Social managers give it to another of the Club's Social managers, and take it from the others, never from themselves. It is standing in the Club, but over nothing of its Leagues or members: to add a member to a session's list, they see the members' names, as a League manager does.

**Coaching manager**:
A Club role whose holder looks after that Club's Coaching: its timetable, its coaches, and calling a week off. A Manager of the Club grants it, to anyone with a Player in it, and may take it. It can be held beside the other two. It covers all the Club's Coaching, so nothing is assigned. A coach needn't hold it, or have an account.

**RSVP**:
A Player's reply to a Social's session: In, Maybe or Out, while it's open, until it starts. Each Player replies for themselves, and each session starts with none. The Ins, in reply order, make the session's list, which its manager may reorder: replying In again after Out or Maybe goes to the end. A Maybe is shown but never given a place. Where the session has singles, a reply can say "Happy to play singles". A Player outside the series' limits (a Level range, by their Level in the series' Club, which a Player with no Level there is outside too, or the other gender) can't reply In or Maybe, though Out is always theirs, and a manager can still add them; one whose gender isn't set may reply to a one-gender series. For an invitation-only series, the invitation decides instead: a Player invited replies whatever the limits, and one not invited can't reply In or Maybe: a manager adding them to a session invites them. Taken off by the manager, a Player has no reply. Only those who run the Social see who said Out and, while the session is open or under way, who hasn't replied (see Follow). It's a sign-up queue: nobody votes or chooses.
_Avoid_: Vote

**Guest**:
Someone with no account whom a Social manager adds to a session's list by name, with an optional Level, to play in its draw: they count as its start (1,500 with none), in the draw and in the nightly replay, whichever the Club's draws go by. A guest is always In, at the end of the list when added. A guest's name is kept with the session for 24 months, then forgotten and shown as "Guest" (ADR-0024).
