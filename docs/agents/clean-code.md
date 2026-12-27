# Clean code

The rules the owner chose on 2026-12-10 for the code written and reviewed here (#372). A rule broken on a line a PR adds or changes is a review finding. Each rule is here to make the code clearer: where applying one wouldn't, say so in the PR and leave the code as it is.

## Both projects

- **DRY: each fact or rule has one home.** Extract a repeat when the copies say the same thing and would change together. Code that only looks alike stays apart: the Socials' week-status refusals each have their own words.
- **YAGNI: build what the issue asks for, now.** A finding is any of: a feature added just in case, an abstraction with no use today, a requirement nobody has asked for yet, or an optimisation with no measurement behind it.
- **KISS: a function does one job a reader can name,** and so does a class or a module. There's no line limit. A step earns its own function when it would otherwise need a heading comment.
- **Comments say why.** Keep a reason the code can't show, a warning, or a cited doc (an ADR, a library's docs). A comment that restates the code goes, and one a name can replace becomes the name. Code explains itself: a function's name and types say what it does, so an unclear name is corrected, not explained. History lives in the commit or the PR: issue numbers and "owner, date" notes stay out of the code. Code that's no longer used is deleted, never commented out.
- **Dead code is deleted:** an unused variable, function, parameter, export or file.
- **Boy Scout:** leave each file your PR touches cleaner by these rules, where the tidy-up is small and beside your change. Other files get an issue, and so does the work under "Catching up", which has PRs of its own.
- **Consistent within a project:** write it the way the API, or the web, already does. A better way replaces the old one everywhere, in a PR of its own.

## The API (C#)

- **An enum's behaviour lives on one type.** What differs per value (a Team's size, how a League Type ranks or pairs) is answered in one place, as `LeagueFormat` is, and callers ask it by name. A finding is the same `switch` or `== LeagueType.Foursomes` check in a second place. A status mapped to a message in one place stays a switch. Its discard arm may answer for the statuses left over, as `SocialDrawing.MakeClosed` does; where every value has its own arm, the discard the compiler asks for throws, naming the value (`LeagueFormat.Of`).
- **An interface needs a second user:** a second implementation, a test fake, or an ADR naming the planned one (`INotificationQueue`, ADR-0040). Otherwise the class is used directly.
- **Dependencies arrive as parameters** (`docs/agents/api-endpoints.md`); nothing builds its own. Compose behaviour from small classes before inheriting it. A factory or builder is for construction that takes more than a constructor call, and a design pattern is for when it makes the code shorter to read.
- **Read it, 404 if it's not there,** in one test that names what was found: `if (await … is not { } joinRequest) { return TypedResults.NotFound(); }` (`TakeBackLeagueJoinRequest`). A plain null test, of a value already in hand, stays `is null`. Older code changes to it only on a line a PR touches.
- **A refusal's code has one home:** a value of `RefusalCode`, sent through `Refusals` (`Refusals.Conflict(RefusalCode.StageClosed, "…")`), which the contract carries.
- **Concurrency:**
  - Locking has its own class per thing locked (`AddressLock`, `DefaultTimesLock`), apart from the feature code that calls it. A new one goes in its feature's folder, as they do. Its number and the SQL are in `Data/AdvisoryLocks.cs`.
  - A lock covers the smallest thing that keeps the rule: one League's results, one email address.
  - Its transaction holds only the reads and writes the lock protects. Anything slow (email, notifications) happens after the commit.
  - State shared in memory uses a thread-safe type (`Channel<T>` in `InProcessNotificationQueue`).
  - Know what runs where: a request, the notification background service, and a scheduled job each have their own scope and `DbContext`.

## The web (TypeScript)

- **Every named function declares its types,** its parameters' and what it returns, so a reader has them without a language server and a change to what it gives back fails at the function. A component returns `ReactNode`, a page `Promise<ReactNode>`, a server action what its caller gets (`Promise<Written>`). A callback written in place (`.map((game) => …)`, `onClick`) takes its types from where it's passed. Lint fails on a return type left out.
- **A switch over a union is fine when a new case fails the build.** It names every case, has no `default`, and every case returns under a declared return type (`describePlace` in `lib/social.ts`). A switch that doesn't return ends with a `never` check: `const unhandled: never = value`.
- **A page reads its data and lays out named section components.** Each section is one job.
- **A refusal's code is checked by the build.** The write's words table has a code's words (`.on(409, "admin-kept")` in `lib/actions/admin.ts`, ADR-0042): a code with no words doesn't compile, and nor do words for a code that's neither in the API's contract nor the web's own.
- **What members read lives in `web/src/words/`,** a typed file for each area, and the code reads it by key (`profileWords.players.title`). A sentence that needs a value is a function of it, taking an object once it needs two, so a missing key or value doesn't compile. A key says where the words show or what they answer, not what they say. An area's notices are declared in its file too. Areas are moving there one at a time (#710): lint keeps words out of the code of those listed in `WORDS_MOVED` (`web/eslint.config.mjs`), so a new area's files go on that list from the start. Stories and tests, the end-to-end ones too, read a moved area's words from the same files, so there is one copy to keep. A change to a sentence is reviewed where it's made, in `src/words/`: Chromatic shows it only where a story or screen is pictured. A test writes out what it made up itself (a name, a score, a date), and what a function works out (`pushNews`), so its logic is still tested.
- **The API sends codes and data, the web has the words** (owner, 2026-12-26). A new refusal's title and detail are plain and technical, for a developer, and the web has words for its code. Emails are the one exception: the API sends them itself, so it has their words. The older refusals, fields' errors and notifications still carry words from the API, and change with #710.
- **Types are structural,** so the interface rule above has no TypeScript counterpart: declare a type where it's used.

## Catching up

#372 reviewed both projects against this doc. The comments are swept, and the longest pages, forms and handlers are split. What's still to split, whatever its length, is listed in #714, each in a PR of its own. The review flags changed lines only.
