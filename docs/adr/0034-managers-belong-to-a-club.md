---
status: accepted, superseded in part by ADR-0038
---

# Managers belong to a Club, and Leagues have their own managers

Manager was one role on the User, and whoever held it managed every Club (ADR-0003, ADR-0022). The owner (2026-11-24): that is wrong, a Manager belongs to a Club (#110). It had to change before a second Club could be created.

**Amended (2026-12-12): a manager's roles are read once per request (#467).** The Decision says `Access/ManagerAccess` reads from the database on every call. Within one request, whether someone runs a Club, a League or a Social is now read once and remembered. Each request reads it afresh, so a granted or removed role still takes effect on the next request.

## Decision

- **A manager's role is a row, not a flag.** `ClubRoles` holds a Club, a User and a kind (`Manager`), one row per Club and User. The flag on the User is gone, so nothing can read it by mistake. Admin stays on the User, and an Admin manages every Club.
- **An Admin makes any User a manager of a Club, one or several** (`PUT`/`DELETE /clubs/{clubId}/managers/{userId}`, the Admin page's Roles sheet, one line per Club). A manager needn't play. The role stays until it is removed, whatever happens to their Players.
- **A Club's manager runs the Club and every League in it.** `Access/ManagerAccess` says so, from the database on every call, and the routing tables' policies and the handlers shared with Players all ask it (ADR-0017). A granted or removed role takes effect on the next request.
- **403 to someone who can see the thing, 404 to anyone else.** A member of the Club, a participant in the League, or anyone with a role there is told it isn't theirs to manage. An outsider is told nothing is there, as for anything else they may not know exists (ADR-0017). An outsider who used to get 403 now gets 404.
- **The web asks, it doesn't work it out.** `/auth/me` returns `admin` and `manages`; `GET /clubs` lists only the Clubs the caller has a role in (every Club for an Admin); a Game says whether the caller may manage it (`canManage`).
- **A Manager's add by email affects only their own Club.** The new Player doesn't join the login's other Clubs. A pre-approval another Club made for that email still stands: that was that Club's own decision.
- **A League can have its own managers (#220).** There are two things, held apart:
  - **The League manager role** (`ClubRoles`, kind `LeagueManager`) lets its holder create Leagues in that Club. Creating one gives them it. One row per Club and User: a manager outranks a League manager, and is made one by raising the row.
  - **An assignment** (`LeagueManagers`: a League, a User) lets that User run that one League, fully, whether or not they hold the role. It gives no say over the Club's members, or over who else runs the League.
  - A Club's managers and Admins need neither. **A League with no manager of its own is run by its Club's managers**, and says so.
- **A Club's managers and Admins grant both** (`PUT`/`DELETE /clubs/{clubId}/league-managers/{userId}` and `/leagues/{leagueId}/managers/{userId}`), **to anyone with a Player in that Club** (approved, not just asking), otherwise a 409 `no-player-in-club`. Either stays until it is taken, whatever happens to their Players. Taking the role keeps the assignments, which are taken on each League.
- **A League manager sees their own Leagues, and names.** Their list is the Leagues they run. Adding someone to a League shows every Club member's name, and emails only to a Club's manager (`GET /leagues/{leagueId}/addable-players`), so two members with one name can't be told apart by a League manager. They see email, gender and rating for the Players in their Leagues or asking to join.
- **Players see who runs their League, by name** (the ladder and a Game): the manager's Player in that Club, or "a manager" if they have none there. Never an email. Its Club's managers run it too, and the page names only those it was given to.

## Considered

- **Keep the flag, and add a list of Clubs beside it.** Two records of one thing that can disagree; the flag would go on being read by mistake.
- **A role claim per Club in the session.** Every request would load every role to use few, and the session scheme isn't where a rule about a route's ids belongs.
- **League managers as Club managers with fewer rights.** They would still be staff of the whole Club, and a League's own manager would need a flag on each handler. A separate table keeps "runs this League" one question.
- **Row-level security** (ADR-0003) still waits for a second real club. This scopes who may manage, not which rows a query sees.

## Consequences

- **A Manager of the old kind becomes a manager of every Club there was when the migration ran**, so nobody loses access (production had one Club). The migration can be reversed: whoever manages any Club gets the flag back.
- **Rolling back past this change** leaves managers without access, since the old code reads the flag the migration cleared. Reverse the migration, or have an Admin grant the roles again.
- **Creating a second Club is safe now.** ADR-0022 said not to until this was built.
- **The matrix of who may call what** (`ManagerAccessTests`) also has the League's manager, another League's manager and a League manager with no League, each of whom has left the Club since: an assignment or a role counts by itself.
- Every operation's callers are listed in `ManagerAccessTests`, now including the Club's manager, another Club's manager and a participant who has left the Club.

**Amended (2026-12-02) — Social managers, and one role of each kind (#15, ADR-0038).** A third kind of role, `SocialManager`, runs a Club's Socials. A Club's managers give and take it (`PUT`/`DELETE /clubs/{clubId}/social-managers/{userId}`), to someone with a Player in the Club, as for League managers. Someone can be a League manager and a Social manager at once, so `ClubRoles` now holds one row per Club, User and kind, not one per Club and User. A Club manager still holds that one role, which covers the others: making someone a Club manager replaces their other rows, and taking it leaves none behind, as before. Until Socials exist the Social manager role gives nothing: it isn't standing in the Club, so its holder doesn't see Manage, can't create Leagues, and gets 404 where an outsider would. `ManagerAccessTests` has a Social manager who has left the Club, answered as an outsider.

**Amended (2026-12-03) — the Social manager's standing (#15, ADR-0038's implementation notes).** Socials exist now, so the Social manager role is standing in its Club, as a League manager's is: its holder gets 403 where an outsider gets 404, and `GET /clubs` lists the Club for them. They create Socials there, and run those they create or are given (`SocialManagers`, a Social and a User) while they hold the role: unlike a League's assignment, one given to them counts only with it. A Club's managers run every Social, and give and take them (`PUT`/`DELETE /socials/{socialId}/managers/{userId}`). A Club's Socials are seen by its members, its Social managers and its managers. `GET /auth/me`'s `manages` stays about Leagues; `managesSocials` is the new role's, and since PR 4a (#331) the web shows Manage for either. `ManagerAccessTests` has a Social manager with no Social, the Social's manager and another Social's manager, each of whom has left the Club.

**Amended (2026-12-04) — no role, no League, and a League's managers say who else runs it (#341).** The owner decided on #120 (2026-12-03): "if role is taken the access should be lost", and "there should be ability to have multiple social/league managers on one league/social, mainly in case main manager isn't available". This replaces "an assignment … whether or not they hold the role" and "taking the role keeps the assignments" above.

- **A League given to someone counts only while they hold the League manager role in its Club** (a Club manager's covers it), as a Social does (ADR-0038). Taking the role takes every League they run there, and giving it back gives them back: the assignments stay, and count again. `Access/ManagerAccess` asks it for every League rule, and the managers a League names (its page, its ladder and a Game, `LeagueManagerList`) are those who count. An assignment alone is no standing in the Club, as a Social's isn't: someone whose role is taken and who has left the Club is answered as an outsider (404).
- **Giving a League gives the role.** A Club's manager or an Admin who gives a League (`PUT /leagues/{leagueId}/managers/{userId}`) to someone with a Player in the Club who doesn't hold the role makes them a League manager there, so they also create Leagues. Only they grant it this way. A Club manager gets no second row.
- **A League's own managers say who else runs it**, as the Club's managers and Admins do. They give it only to someone who already holds the League manager role in the Club, else a 409 `not-a-league-manager`, and never give the role. They take it from its other managers, but not from themselves (409 `self-removal`): a Club's manager does that. Both routes now take the `LeagueManager` policy, and the handlers ask `ManagerAccess.RunsClubAsync` which kind of caller it is. `LeagueClubManager` is gone. `GET /leagues/{leagueId}/addable-managers` lists whom the caller could give it to: every member for a Club's manager, with emails, and the Club's League managers for its own, by name alone, as above.
- **The migration (`LeagueManagerRoles`)** gave the role to everyone given a League in a Club where they held no role that runs Leagues, so nobody lost one on deploy, whether or not they were still in the Club. It changes data only. Reversing it keeps the roles: a row it gave can't be told from one granted before or since, and the code before it lets a League manager do no more with the role than create Leagues.
- `ManagerAccessTests` adds a League's manager whose role was taken, who has left the Club: an outsider's answers. The League's manager and another League's manager now hold the role, so create Leagues.
