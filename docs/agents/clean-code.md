# Clean code

The rules for code written and reviewed here, in the API, the web and their tests (#372). They are Clean Code's, as this repo applies them: where an ADR already decided a point, the rule says so and the ADR stands. Code that breaks a rule is a review finding.

**Leave what you touch cleaner,** within the ticket's scope. A cleanup bigger than the change is its own ticket.

## Names

- A name says what a thing is for, in `CONTEXT.md`'s words as defined (Club manager, Stage, Side, Social…). It's pronounceable and searchable.
- Types are nouns; methods and functions are verbs (`GameRules`, `LockAsync`, `closeStage`). An endpoint's static class is named for its action (`ArrangeGame`, ADR-0010; it's also the OpenAPI operation id), and a React component for what it shows (`SubstitutesCard`).
- Name the thing itself: `data`, `info`, `item`, `helper`, `util` and `obj` name nothing.
- Manager is a domain role (Club manager, League manager, Social manager). A name may carry it for that role (`LeagueManager`, `AssignSocialManager`), but never as a generic suffix for something that handles a thing (`ScoreManager`).
- A name carries no type or scope (no Hungarian, no `str`, no `m_`). C#'s `I` on interfaces and `_` on private fields are the language's conventions, and stay.

## Functions

- **Small, and doing one thing at one level of abstraction.** Past about 20 lines, look for a second thing hiding inside, and extract it.
- **Three arguments at most.** More that travel together become a record or an object. Endpoint handlers are the exception: their parameters are what ASP.NET Core binds and injects (ADR-0010).
- **No flag arguments:** a boolean that picks which of two things a function does. Write two functions, or take a closed set (an enum, a union) that names each case. A boolean that's data (a switch's state, a prop saying what a component shows) is a value, not a flag.
- **A function changes state or answers a question.** A write may return what it wrote (a 201's body, the saved row).
- **It does what its name says and nothing else:** no side effect the name hides.

## Errors

- **Expected outcomes are values; exceptions are for the unexpected.** This is the one place the repo departs from "prefer exceptions":
  - a refusal the API means to give is a ProblemDetails response with its `type` (ADR-0017);
  - the Game rules answer with a `GameAnswer`;
  - the BFF's write module turns a refusal into a notice in the URL (ADR-0042).
  - A bug, a lost connection or a broken invariant throws.
- **A thrown message names what failed:** the call, the id and the status ("PUT /clubs/<id>/join-link failed with 404").
- **Catch only what you handle where you catch it.** Let the rest reach the framework: the API's ProblemDetails, or Next.js's error page.
- **Collections are empty, never null,** where nothing and none mean the same. When they don't (a week's own `CourtIds`, null for the Social's; a read that failed), null is the second state, and the doc comment says what it means.
- One thing that may be absent is a nullable type, checked where it's read: `T?` in C# (nullable references are on), `T | null` in TypeScript (`strict` is on).
- **In code, a caller passes a value or calls an overload,** never a null meaning "the default". A request contract's optional field is the exception: a JSON body leaves it out, and it binds to null (`uint? Version = null` for a first score, ADR-0018; `Guid? PartnerId = null` to ask alone).

## Comments

- **The code says what; a comment says why:** the reason, the rule, the issue or ADR behind it (`#222`, ADR-0018), a warning, or the library doc the code relies on ("Library docs first", `CLAUDE.md`).
- **A comment that restates the code, or explains code a better name could explain, gives way** to the rename or the extracted function.
- **Dead code is deleted;** git keeps it. A TODO names its issue.
- **The public surface has doc comments,** with an example where the use isn't obvious. That means the API's endpoints and contracts (they feed OpenAPI) and a module's exports.

## Objects and data

- **A type is data or an object, not half of each.** Data is a contract record or an EF Core row: properties, little behaviour. An object hides its state behind behaviour.
- **Talk to what you hold.** A chain through other objects' parts (`a.B.C.Do()`) is a smell. An EF Core query across navigations is a query, and fine.
- **A value with rules of its own is a type, not a loose primitive:** a score, a date range, a rating.

## Classes and modules

- **One reason to change.** High cohesion, low coupling, composition over inheritance.
- **Endpoints are static classes with one `HandleAsync`** (ADR-0010, `docs/agents/api-endpoints.md`). An interface earns its place with a second implementation or a test seam (`IEmailSender`, `INotificationChannel`). Dependency injection builds; code uses.
- **A switch over a closed set is the idiom here:** an enum, a union. In TypeScript, make it exhaustive, so the compiler flags a new case: every case returns under a declared return type, or the switch ends in a `never` check. In C#, the build can't (CS8524 asks for a discard arm under `TreatWarningsAsErrors`), so the discard throws, naming the value nobody handled (`ArgumentOutOfRangeException`, `InvalidOperationException`). The smell is the same switch repeated in several places; then the type takes the behaviour.

## Tests

- **F.I.R.S.T.:** fast, independent, repeatable, self-validating and timely.
  - Each test arranges its own data: e2e through the scenario module (#291), integration tests with their own rows.
  - A test's order and timing don't matter.
- **One concept per test;** several asserts on one result are fine.
- **Arrange, act, assert,** in that order and visible as such.
- **The name says the behaviour:** what, when, and the outcome (`Someone_it_isnt_for_is_told_so_before_anything_about_the_Game`).
- **Test code keeps these rules too.**

## Simplicity

- **DRY:** one meaning lives in one place. Look for an existing helper before writing one.
- **YAGNI:** build what the ticket asks, with nothing for a future it doesn't name.
- **KISS:** the plain way first. A pattern only where it removes code.

## Smells

Look for:

- long functions or classes;
- duplication;
- dead code (unused variables, parameters, exports);
- feature envy, and inappropriate intimacy;
- long parameter lists;
- primitive obsession;
- temporary fields;
- the same switch in several places.

Each is a reason to refactor. Refactor in small steps, with the tests green before and after.

## Concurrency

- **Concurrent writes are settled in the database, not with locks in the process:**
  - a row version (Postgres's `xmin`, ADR-0018) where two people may change one thing;
  - a transaction where a change spans rows.
- **Shared in-process state is immutable or thread-safe.**
- **Async all the way down:** `await`, with the `CancellationToken` passed on. Never `.Result` or `.Wait()` on a task.

## Formatting

Layout is decided by Prettier (ADR-0037, 140 columns) and `dotnet format`. Beyond them:

- keep files small and focused;
- keep related code together;
- put a blank line between ideas.

## Source

Adapted from "Clean Code Rules for AI Code Generation" in [luongnv89/claude-howto](https://github.com/luongnv89/claude-howto/blob/main/clean-code-rules.md), under the MIT License:

> Copyright (c) 2024 luongnv89
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
