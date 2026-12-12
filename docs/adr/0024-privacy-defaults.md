---
status: accepted, superseded in part by ADR-0044
---

# Privacy: standard defaults for a small UK club app

The app holds members' email addresses and their Players' names, gender, Level and Rating, including Players a parent holds for their children. We start with the common, minimal setup for a small club app, and change it later if the club needs more (#51, decided 2026-11-13: "start standard, don't overcomplicate").

- **Controller:** Hits & Giggles. The name (`PRIVACY_CONTROLLER`, defaulting to it) and the address for data requests (`PRIVACY_CONTACT_EMAIL`) come from configuration. Production's address is a repository variable the owner sets (not a secret: the notice shows it publicly), and Terraform requires it: the notice must give the controller's contact details.
- **Lawful basis:** legitimate interests, to run the leagues and socials members take part in. No consent banner, and no email but sign-in links.
- **Cookies:** the session and acting-Player cookies, both strictly necessary, and for someone who runs more than one Club, the one they opened last (amendment below). No analytics or tracking.
- **Children:** a child's Player is held by a parent's login, with no email or login of its own. Children don't sign in.
- **Players a Manager adds:** a Manager may add a member by name and email before they sign in. The sign-in email links to the notice.
- **What the notice lists:** the email address, when they last signed in, which Clubs and Leagues they manage and whether they're an Admin; each Player's name, gender, Level and Rating; Club and League memberships, requests to join or leave and their answers (#21), Games and Scores; the days a Player picks as free to play, each with its time, their default times, and a Game's agreed Date, start time and Court note (#9, #276); addresses a Manager pre-approves before the person signs in; and each sign-in link with its address, until the nightly purge (#112).
- **Sign-in requests:** an unsalted SHA-256 of the client's network address is kept with each sign-in link and goes with it in the nightly purge (#108, #112). It is pseudonymous, not anonymous (it could be matched back), and the notice says so.
- **Who sees it:** in the club, Admins see email addresses and roles; Managers see their Clubs' members with email addresses, requests and pre-approved addresses, and no other Club's (ADR-0034); a League manager sees the names of their Club's members, to add them, and the email address, gender and rating of the Players in the Leagues they run or asking to join one (#220); members see Players' names, Games and Scores, and who runs their League by name, never by email. A Player's default times and whole list of free days reach only that Player. A Game's own Players see the days and times that suit everyone in it, which shows each of them where the others' free times overlap with theirs; nobody else sees them. Its agreed Date, start time and Court note reach whoever can see the Game (#9, #276). The notice's "Who sees it" says both. A Player in a Game, or a manager of its League, sees the names of its Club's members (never emails), to pick a Substitute (#11); a Substitute from outside the League sees that one Game, with its Players, Score and shared times, and not the rest of the League. Outside the club, none, beyond the providers that run the app: Microsoft Azure (hosting, sending email), Neon (database) and Cloudflare (forwarding email sent to the privacy address, ADR-0020).
- **Deletion:** a member emails the contact address, and an Admin deletes the account. The User, sessions and tokens go, and their Players are anonymised as "Former player", so others' results stay intact (#116). Their free days and default times go too (#9, #276).
- **Retention:** an account with no sign-in for 24 months is deleted the same way, by a scheduled job (#117), unless it has never been signed in to (amendment below). Database backups are kept 14 days, plus 7 of soft delete (#137), so the notice says "up to three weeks".

The notice is a public page, `/privacy`, linked from the login page, the app shell and the sign-in email.

## Consequences

- **Deletion is built (#116, 2026-11-24).** An Admin removes the User on Admin (`DELETE /users/{userId}`, `AccountDeletion`), and the retention job uses that path. Their Players keep their places, Games and Scores as "Former player", with Gender and Level cleared, so nobody else's results change. They leave their Clubs. Their sign-in links, invites and sessions go, and the email can sign up again as a new account. Rating, a Manager's seeding number, stays with the Former player. The notice said that retention wasn't in place yet, until #117.
- **The last sign-in is recorded (#117, part 1, 2026-11-24).** Redeeming a sign-in link sets `Users.LastSignedInAt`. A session lasts 30 days and isn't extended by use, so someone who uses the app signs in at least that often, and the last sign-in stands for the last use. It is null for a User a Manager added who hasn't signed in, and for one who hasn't since this was added. Nothing was filled in for existing Users: their next sign-in does it. The job that deletes after 24 months is part 2. No account can be due before November 2028.
- **League managers (#220, 2026-11-25).** What a League manager sees is limited to names, and to the Players in the Leagues they run (ADR-0034). They keep that while they keep a League or the role, which stay until a Club's manager takes them, even if they leave the Club.
- **Substitutes (#11, 2026-11-30).** Naming a Substitute needs someone to pick: `GET /games/{gameId}/substitute-candidates` lists the Club's active members by name, not email, to a regular of the Game or a manager of its League, and only while one may be named, so a Player who runs nothing now sees the Club's member names, as a League manager does. A Substitute, who may come from outside the League, sees their Game alone (its Match screen and Home's "Standing in"): its Players, Score, history, agreed Date and the times that suit everyone in it, and enters its score and arranges it, but doesn't see the ladder, Standings or the League's other Games. Their free days in that Stage count to the Game's shared times, as a Player in the League's do, and stay theirs alone. The Game keeps who played it, Substitutes included, with its Score. Deleting a Substitute's account takes them off a Game not yet played; one they played keeps them as "Former player".
- A change to what the app stores, who it shares with, or how long it keeps data updates the notice and this ADR together.

## Considered

- **Consent for everything.** Not needed: running the leagues members joined is the purpose, and nothing optional is collected.
- **A self-service delete button.** Deferred: requests are rare in a club, and an Admin handling them keeps a person in the loop.

**Amended (2026-11-26): the retention job (#117, part 2).** `purge-inactive-accounts` runs daily and deletes, through `AccountDeletion`, every account whose last sign-in is over 24 months ago, whether or not its Players are in a League; their results stay, as Former player's. An account never signed in to stays (owner, 2026-11-26): a Manager can add a member by name and email and record their scores, so a regular player may never sign in.

Users who signed in before the last sign-in was recorded (part 1) have none on record either. The app isn't live yet, and the owner clears the production database at the next release (2026-11-26), so every account there has its sign-ins recorded from the start. No account can be due before November 2028.

**Amended (2026-12-02) — Level and Rating set by Club managers, and Social managers (#15, ADR-0038).** A Player's Level is no longer the holder's: a Club's managers give it, as they give Rating, which is back on Manage. The notice says the club's managers set both, and that managers see them. Social managers are a role now, and see nothing more than any member until Socials are built; the notice says so. Replies to Socials, guests' names (kept with their sessions for 24 months, then shown as "Guest") and what a Social manager sees join the notice when Socials are built.

**Amended (2026-12-03) — replies to Socials, guests, and what a Social manager sees (#15, ADR-0038).** The notice now lists:

- **Replies:** each Player's reply to a week of a Social (in, maybe or out), with "happy to play singles", and a week's list, in order. Whoever sees a Club's Socials (its members, Social managers and managers) sees each week's list by name. A Player's reply, Out included, reaches its holder; Outs aren't listed for others.
- **Guests:** someone with no account whom a Social's manager adds to a week by name, with a rating for the draw. The name is kept with the week for 24 months, then forgotten by the daily retention job, and the list says "Guest".
- **Social managers** see the names, level, gender and rating of the players on the lists of the Socials they run, and whose gender isn't set; never an email. To add someone, they see the club's members by name, as a League manager does.
- **Deletion:** a deleted account's replies to weeks still to come go; those to weeks played stay, as "Former player". A week a Social drops when it ends goes with its replies and guests.

**Amended (2026-12-04) — League and Social managers see who else holds their role (#341, ADR-0034's and ADR-0038's amendments).** A League's or a Social's own managers now give it to another of the Club's League or Social managers, so to pick one they see which members hold that role, by name, never an email (`GET /leagues/{leagueId}/addable-managers`, `GET /socials/{socialId}/addable-managers`). They saw every member's name already, to add them. The notice's "Who sees it" says so for both.

**Amended (2026-12-04) — a Level per Club (#340, ADR-0038).** Each Club gives a Player its own Level, kept on the membership. Deleting a User deletes their Players' memberships, and the Levels with them, where `Players.Level` was cleared before. The notice says each player has a level in each club.

**Amended (2026-12-11) — a cookie for the Club opened last (#336).** Manage shows one Club per page and opens at the one opened last, which the owner chose to keep in a cookie (2026-12-05). Only someone who runs more than one Club gets it. It holds the Club's id for 30 days, is sent to Manage alone, and goes at sign-out. The notice lists it.

**Amended (2026-12-11) — the notice names Cloudflare (#377, ADR-0020).** Email sent to the privacy address now reaches its inbox through Cloudflare Email Routing. The owner chose to say so in the notice, beside Azure and Neon. It says so only when an address is configured.
