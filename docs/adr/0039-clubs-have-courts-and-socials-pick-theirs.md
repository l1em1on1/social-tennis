---
status: accepted, superseded in part by ADR-0045
---

# Clubs have courts, and Socials pick theirs

ADR-0006 (amended 2026-08-08) kept courts out of the model: "There is no Court entity anywhere in v1." For Socials, a manager set a number of courts, and #344 let them name each court for a week ("Astro 3"). Typing a court's surface, and whether it's closed, every week repeats what belongs to the court. The owner decided on 2026-12-04, on #352, that a Club lists its courts and a Social picks from them:

- "In club page we need to be able to disable the court, in case works are done etc."
- "Lights is just true/false if the court has lights installed."
- "Socials should have option to select regular courts, that can be changed each event. That selection should also replace courts number on the event page."
- "Leagues I don't think have courts selection."
- "Don't worry about existing data right now, there isn't any."

This supersedes ADR-0006's "no Court entity" for Socials only, and amends ADR-0038: a Social's usual number of courts and #344's court names go. ADR-0006's League part stands: Players arrange a League Game's court themselves and may note it (`Game.Court`, free text). So does its deferral of booking and availability.

**Amended (2026-12-12): a draw goes out of date by the courts it fills, not the courts it has.** Where the Decision ("One court fewer makes the draw out of date") and the implementation notes ("Out of date compares the number") say otherwise: `SocialDraw.OutOfDate` compares how many doubles and singles courts the list's places fill now with how many the draw filled, as well as the format, the river start and the rounds. A week on 3 courts with 8 In fills 2, so dropping to 2 courts leaves its draw in date. Fewer filled only because names left, on the same courts and singles, leaves it in date too. The draw still keeps how many courts it was made with (`SocialDraw.Courts`).

## Decision

**A Court**
- **A Court belongs to a Club** (`Courts`): a number, 1 to 99, unique in the Club; a surface, from a fixed list (Astro, Acrylic; others are added when a Club asks); and lights, yes or no. It shows as "Court 6 · Astro · Lights". Lights are shown only: nothing checks them against a week's time.
- **Its Club's managers and Admins** add and change courts (`POST /clubs/{clubId}/courts`, `PUT /clubs/{clubId}/courts/{courtId}`, `Policies.ClubManager`). Social managers only pick. Whoever sees the Club's Socials reads them (`GET /clubs/{clubId}/courts`, `Policies.SocialViewer`), by number, the disabled ones too.
- **Disabled while it can't be played on** (works, repairs), and enabled again after. It is never deleted: a court gone for good stays disabled, so past weeks still show it.

**A Social's courts**
- **A Social picks its usual courts** from its Club's, in order: the first is the draw's court 1, the top court. The number of courts is how many it picks. The form starts the picks in number order, and the manager moves them up or down.
- **A week changes its picks for itself until it starts,** with its other settings. A change to the Social reaches the weeks that haven't picked their own.
- **The request carries `courtIds`,** in order, in place of `courts` and `courtNames`. A 400 for none, more than 30, the same court twice, a court not of the Club, or a disabled court not already picked (by the Social; for a week, by the week or its Social).

**A disabled court**
- It can't be picked anew.
- A Social or a week that picks it keeps it, so it comes back when it's enabled.
- A week that hasn't started plays without it: one court fewer, its places and draw following as for any change of courts. Its managers see "Court 6 is closed", and can pick another court for it.
- A week under way or played keeps the courts it had.
- A week whose courts are all closed has nobody to draw: making its draw is a 409 `no-courts`.

**The draw keeps places, not courts.** As before, it numbers a week's courts from 1, by strength. Its court N is the week's Nth court it plays on, said by the court's number at the Club ("Court 6"). Swapping a court for another changes no game. One court fewer makes the draw out of date, as a lower count did.
A court that closes or opens again ahead of the drawn courts moves the games behind it along by one, as a manager's move would, and the draw stays in date: the top court is still court 1, so the river's order holds. Members read their court as it is now, on their cards and Home (#359 review).

## Considered options

- **Keep the number of courts and #344's names** (#344's "Choices to check" 2). Rejected by the owner: surface, lights and closures are the court's, and a week would retype them.
- **Join tables for the picks** (`SocialCourts`, `SocialSessionCourts`: Social or week, court, position). Rejected: the picks are one ordered value, read and replaced whole, as a week's other settings are. An array keeps "follows the Social" as a null column, and keeps "differs from the Social's" a comparison of two values. It also follows #344's `text[]` of names, which it replaces. *The cost:* the database can't hold the ids to the `Courts` table, so the handlers check them on write. Reads skip an id that isn't one of the Club's courts. Since courts are never deleted, none should be.
- **Separate disable and enable routes.** Not taken: the court's edit sheet sends its number, surface, lights and disabled together, so one `PUT` saves it. Enabling has its own step (below), which the handler takes when `disabled` goes from true to false.
- **Deleting a court.** Rejected by the owner: past weeks must still say where they were played.
- **Courts kept with the draw**, so a game keeps the court it was drawn on, or a draw marked out of date when its courts change (#359 review). Not taken: a court closing ahead of the drawn ones would leave the top court's game with no court while the games behind it stay put, and a draw out of date asks for a new draw, which moves the players too, for what is only a change of courts.
- **A disabled flag, not a time.** Rejected: a week needs to know whether the court closed before it started or after, so the time is stored.

## Consequences

- A Social made before this picks no courts, and its weeks follow it. The `ClubCourts` migration drops the number of courts and the names, with nothing carried over (the owner: there was no data). Until its manager picks courts, nobody gets a place, and its draw can't be made.
- A Club needs its courts listed before its first Social. With none, the Social's form says its managers add them on Manage.
- Closing a court changes the places of every week still to start that picks it, with no notification (as any change of courts, ADR-0038, #22).
- League Games are unchanged. Booking and availability are still deferred (ADR-0006).

## Implementation notes

- **Stored.** `Courts` (an id; `ClubId`, cascading with the Club; `Number`, unique with the Club, checked 1 to 99 by `CK_Courts_Number`; `Surface`; `Lights`; `DisabledAt`, null while enabled). `Socials.CourtIds` (Postgres `uuid[]`, not null, the top court first) and `SocialSessions.CourtIds` (null while the week follows the Social). A week keeps its own only where it differs, so a week set back to the Social's picks follows it again (`SocialWeeks.SetOwn`, `CourtPicks`). `SocialSessions.PlayedWithout` (`uuid[]`, null) lists the courts a week was played without that have opened since (below). An id in the picks that isn't one of the Club's courts, which no request can pick but nothing in the database stops, is left out by `SocialWeeks` alone, so a week's courts, their count and its draw's numbers agree.
- **Disabled is a time** (`DisabledAt`), kept when a disabled court is changed again. A week plays without a court it picks that was disabled before it started, and is still disabled (`SocialWeeks`: a week's `Courts` and `Closed`). So disabling one needs no write to the weeks: those under way or played started before it.
- **Enabling it again** first adds it to `PlayedWithout` on each week that started while it was disabled (`SocialWeeks.KeepCourts`), so the week doesn't take it back, and stops listing it. Nothing else about the week changes: its picks, the other courts closed for it, and whether it has settings of its own ("changed") stay as they were (#359 review).
- **Locks.** Disabling or enabling a court takes its lock (advisory class 1160008), then each Social's that picks it, or has a week that does, by id (1160007), and reads the clock only once they're all held. A week that starts while it waits counts as started, and a draw made meanwhile sees the court as it is afterwards. Nothing takes them in the other order.
- **The draw** keeps how many courts it was made with (`SocialDraw.Courts`), not which. Out of date compares the number. `SocialDrawing.View` says each game's court as `courtNumber`: the number of the week's court in that position, or null if the week now plays on fewer.
- **The reads** give each Social's and week's picks as courts (`SocialCourt`: id, number, surface, lights, closed): a Social's closed while disabled, a week's closed if it plays without it.
