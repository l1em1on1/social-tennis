# Clean code

The rules the owner chose on 2026-12-10 for the code written and reviewed here (#372, ADR-0043). A rule broken on a line a PR adds or changes is a review finding. Each rule is here to make the code clearer: where applying one wouldn't, say so in the PR and leave the code as it is.

## Both projects

- **DRY: each fact or rule has one home.** Extract a repeat when the copies say the same thing and would change together. Code that only looks alike stays apart: the Socials' week-status refusals each have their own words.
- **YAGNI: build what the issue asks for, now.** A finding is any of: a feature added just in case, an abstraction with no use today, a requirement nobody has asked for yet, or an optimisation with no measurement behind it.
- **KISS: a function does one job a reader can name,** and so does a class or a module. There's no line limit. A step earns its own function when it would otherwise need a heading comment.
- **Comments say why.** Keep a reason the code can't show, a warning, or a cited doc (an ADR, a library's docs). A comment that restates the code goes, and one a name can replace becomes the name. History lives in the commit, the PR or an ADR: issue numbers and "owner, date" notes stay out of the code. Code that's no longer used is deleted, never commented out.
- **Dead code is deleted:** an unused variable, function, parameter, export or file.
- **Boy Scout:** leave each file your PR touches cleaner by these rules, where the tidy-up is small and beside your change. Other files get an issue, and so does the work under "Catching up", which has PRs of its own.
- **Consistent within a project:** write it the way the API, or the web, already does. A better way replaces the old one everywhere, in a PR of its own.

## The API (C#)

- **An enum's behaviour lives on one type.** What differs per value (a Team's size, how a League Type ranks or pairs) is answered in one place, as `LeagueTypeTeams.TeamSize` is, and callers ask it by name. A finding is the same `switch` or `== LeagueType.Foursomes` check in a second place. A status mapped to a message in one place stays a switch. Its discard arm may answer for the statuses left over, as `SocialDrawing.MakeClosed` does; where every value has its own arm, the discard the compiler asks for throws, naming the value (`TeamSize`).
- **An interface needs a second user:** a second implementation, a test fake, or an ADR naming the planned one (`INotificationQueue`, ADR-0040). Otherwise the class is used directly.
- **Dependencies arrive as parameters** (`docs/agents/api-endpoints.md`); nothing builds its own. Compose behaviour from small classes before inheriting it. A factory or builder is for construction that takes more than a constructor call, and a design pattern is for when it makes the code shorter to read.
- **A refusal's code has one home.** Today, a code sent from more than one place is a constant (`GameRefusal.StageClosed`). Once the contract carries the codes ("Catching up"), each is a typed value there.
- **Concurrency:**
  - Locking has its own class per thing locked (`AddressLock`, `DefaultTimesLock`), apart from the feature code that calls it. A new one goes in its feature's folder, as they do, with the next free lock number, added to the advisory-lock classes in `docs/architecture.md`. Once the one module for advisory locks exists ("Catching up"), the number and the SQL come from it.
  - A lock covers the smallest thing that keeps the rule: one League's results, one email address.
  - Its transaction holds only the reads and writes the lock protects. Anything slow (email, notifications) happens after the commit.
  - State shared in memory uses a thread-safe type (`Channel<T>` in `InProcessNotificationQueue`).
  - Know what runs where: a request, the notification background service, and a scheduled job each have their own scope and `DbContext`.

## The web (TypeScript)

- **A switch over a union is fine when a new case fails the build.** It names every case, has no `default`, and every case returns under a declared return type (`describePlace` in `lib/social.ts`). A switch that doesn't return ends with a `never` check: `const unhandled: never = value`.
- **A page reads its data and lays out named section components.** Each section is one job.
- **A refusal's code is checked by the build.** Today that's the write's words table (`.on(409, "court-number-taken")` in `lib/actions.ts`, ADR-0042): a code with no words doesn't compile. Once the API's contract carries its codes ("Catching up"), they come from the generated client's types.
- **Types are structural,** so the interface rule above has no TypeScript counterpart: declare a type where it's used.

## Catching up

Older code doesn't match yet. #372 holds the review of both projects against this doc and the list of what's known: `INotifier` to its class, one module for the advisory locks, a type for League Type behaviour, typed refusal codes, dead-code checks in both builds, the comment sweep, and the longest pages and handlers. Until each lands, its rule applies to the lines a PR adds or changes: Boy Scout leaves that work to its own PR, so a one-line fix doesn't strip a file's old comments. The review flags changed lines only.
