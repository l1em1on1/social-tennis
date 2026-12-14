---
status: accepted
---

# A court's closures tell its managers, and change no week

**Amended (2026-12-13) — another Social with a court at the same time is a heads-up too (#498).** The owner decided, on #498, that where a Social's or a week's courts are picked, a court picked that another Social of the Club has at the same time says so beside it, naming that Social, even to a Social manager who doesn't run it: its Club's members see every Social of it on the Socials tab. Like a closure, it never stops a pick or a save.

- **A Social's usual courts** meet the other Socials' usual courts on its weekday, where their usual times meet. **A week's** meet what the others have on its date: each other's week's own courts and times where it set them, its Social's otherwise.
- **Times meet** when each starts before the other ends, so back to back (one ends at 20:00, the other starts then) don't.
- **A Social that has ended doesn't count,** nor a cancelled week.
- **The reads behind the two edit pages** give those who run the Social every court the others have then, picked or not (`courtClashes` on `GET /socials/{socialId}` and `GET /socials/{socialId}/sessions/{date}`, worked out in `Features/Socials/CourtClashes.cs`), so the picker follows the picks before they're saved. Members get none, nor do the Socials tab's weeks, which pick no courts. They're worked out for the times as saved: a time changed on the form counts once it's saved.

ADR-0039 let a Club's managers disable a court while it can't be played on: weeks still to start then played without it, a draw had one court fewer, it couldn't be picked anew, and enabling it again took the lock of every Social that picked it. On 2026-12-13 (#497, then #499) the owner decided that a closure is information for a manager, not a rule:

- Past weeks: it doesn't matter whether a court was closed.
- Weeks to come: it's a heads-up, so the manager picks courts knowing it, and nothing stops them picking a closed court.
- A closure is rare, so the rules built around it cost more than they give.
- As a period, a closure can be set ahead, such as works on a court for a week.

This supersedes ADR-0039's "A disabled court" and the parts of its decision, options, consequences and implementation notes that rest on it: `DisabledAt`, `PlayedWithout`, `KeepCourts`, the locks taken to disable or enable a court, and the `no-courts` refusal. The rest of ADR-0039 stands.

## Decision

- **A closure is a period of whole days on one court,** in its Club's time zone (ADR-0016): a first day, and a last day or none ("until further notice"). It can start in the past or ahead. A court gone for good has a closure with no last day, and is still never deleted. A court can have several, and they may overlap.
- **A Club's managers (and Admins) add, change and remove them,** on the court's sheet on Manage. Nobody else can.
- **It changes no week, draw or pick.** A week plays on the courts it picks, its places and its draw count them, and a closed court can be picked for a Social or a week like any other.
- **Its managers get a heads-up:**
  - **on a week:** each court the week picks that's closed on its date says so, with the closure's days ("Court 6 is closed 3–10 March"). Of several closures that day, the one that ends last.
  - **where courts are picked:** the court pickers show each court's closures. On a Social's form, every one not over yet; on a week's, the one on that week's date.
- **Members aren't shown closures.** The API gives them none.
- **The past is untouched:** a closure over by today isn't listed, and nothing about a week changes when one is added, changed or removed.

## Considered options

- **Keep ADR-0039's rules and add periods to them.** Rejected by the owner: the rules cost more than they give for something this rare.
- **Refuse overlapping closures.** Not taken: two closures on one day say nothing wrong, and refusing them would need a lock per court for what is only information.
- **A heads-up on a Social's usual courts,** as well as on its weeks and its form. Not taken: a Social has no date, so which closure to show would be a guess. Its weeks, and the picker on its form, say it.
- **Showing closures to members.** Out of scope (#499).

## Consequences

- A disabled court becomes a closure from the day it was disabled, where its Club is, until further notice (the `CourtClosures` migration). `PlayedWithout` goes with nothing carried over, so a week played without a court it picked now reads as played on every court it picked, and its draw's games are numbered on them. So does a week still to start that picks a court disabled at the release: its places count that court again, and a draw already made for it numbers its games over every court picked, so games shown on one court may now read another. Nobody is told. The owner chose this on 2026-12-13: a closure changes no week, played or still to start, and nothing takes a court out of a week's picks, so the old rule's changes aren't carried into the new data. The app had no members then.
- The `no-courts` refusal goes. A week with no court left to count, which only a Social made before ADR-0039 can be, now gets `too-few-to-draw`.
- Changing a court takes no lock: its number's uniqueness is the database's to hold, and a closure has no rule to guard.
- #498 (a heads-up when another Social has the same court) builds on the same heads-up.

## Implementation notes

- **Stored.** `CourtClosures` (an id; `CourtId`, cascading with the court; `FirstDay`; `LastDay`, null until further notice; `CK_CourtClosures_Days`: no last day before the first). `Courts.DisabledAt` and `SocialSessions.PlayedWithout` are no longer mapped. The migration keeps them for one release, since the revision before reads them while it still serves on the new schema, and the `DropReplacedCourtColumns` migration, a release later, drops them (#505).
- **Routes,** each `Policies.ClubManager`: `POST /clubs/{clubId}/courts/{courtId}/closures` (`AddCourtClosure`), `PUT` and `DELETE …/closures/{closureId}` (`UpdateCourtClosure`, `RemoveCourtClosure`). A 400 for a last day before the first; a 404 for a court or closure that isn't the Club's. `UpdateClubCourt` no longer takes `disabled`.
- **Reads.** `GET /clubs/{clubId}/courts` gives each court's closures not over by today (`ClubCourt.Closures`), to its managers and Social managers only. A week's courts (`SocialCourt.Closure`, on the week, the weeks' list, a Social's next week and the Socials tab) carry the closure on the week's date to those who run the Social. A Social's usual courts carry none.
- **The weeks.** `SocialWeeks` reads no closure: a week's courts are its picks (`SocialWeek.Courts`). Advisory lock 1 160 008, the court's, is retired: no new lock takes it.
