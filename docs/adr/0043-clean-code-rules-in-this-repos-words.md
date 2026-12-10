---
status: accepted
---

# Clean-code rules, in this repo's words, chosen from examples

The owner asked on 2026-12-06 for clean-code rules for agents writing code and for the CI review (#372), from luongnv89/claude-howto's `clean-code-rules.md` (MIT). A first version took the source word for word, with a list of exceptions (#373). Each review round found another rule that, read strictly, flagged code built that way on purpose: create endpoints that return what they made, `TypedResults.Created(null, …)`, lists where null is a second state. It was closed without merging.

On 2026-12-10 the owner narrowed the source to a focus list (DRY, YAGNI, KISS, Boy Scout, self-documenting code, consistency, comments, concurrency, system design, code smells), and chose each rule from examples of this code.

## Decision

- **`docs/agents/clean-code.md` holds the rules in this repo's words,** in three parts: both projects, the API (C#) and the web (TypeScript). The source's text stays on #372 as reference. Nothing is copied from it, so the doc carries no licence notice.
- **The CI review checks the doc on the lines a PR adds or changes** (`review.yml`).
- **The rules, where the owner chose between options:**
  - **DRY** applies where it makes the code clearer, never for its own sake.
  - **An interface needs a second user:** a second implementation, a test fake, or an ADR naming the planned one. This replaces the source's "program to interfaces".
  - **Comments keep the why.** Restating comments go, and issue numbers and "owner, date" notes move to the commit, the PR or an ADR.
  - **Function size has no number:** one job a reader can name.
  - **Switches split by language.** In C#, what differs per enum value lives on one type; a status mapped to a message in one place stays a switch. In TypeScript, a switch over a union is fine when a new case fails the build.
  - **Concurrency rules are the API's only,** with one module for the advisory locks. Until it's built, a new lock sits in its feature's folder, as today's do.
  - **Refusal codes are typed** in the contract, once that's built; until then the web's words tables check them (ADR-0042). **Ids stay `Guid` and `string`.**
  - **Dead code is checked by tools** in both builds.
- **How an agent works** (ownership, initiative, collaboration, and correcting a design that's grown) is in `CLAUDE.md`, since a review can't check it on a diff.
- **Catch-up starts with a full review** of both projects against the doc, its findings filed on #372 before any fix.

## Considered options

- **The source as written, with exceptions** (#373). Rejected: the exceptions list grew with every review, and rules such as "don't return null" and "separate commands from queries" had no reading that fit the API's contracts.
- **Tool checks only.** Rejected by the owner: most of the focus list (one job, comments that say why, behaviour on a type) is judgement a linter can't make.
- **A type per id** (`LeagueId`, `PlayerId`). Rejected: an EF Core converter for every id column and a change to about 180 contract records, against 14 methods where two ids could be swapped.
- **Polymorphism for every switch.** Rejected: turning `LeagueType` into a class hierarchy would change the database mapping, the OpenAPI document and the generated client. A type that answers for the enum gets the same result behind it.

## Consequences

- Older code doesn't match yet: #372 lists what's known. Until each piece lands, its rule applies to new and changed lines, and Boy Scout leaves that work to its own PR.
- The comment rule removes most issue references from the code (about 1,800 comment lines cite an issue, an ADR or the owner today), so a commit message or PR must carry that history.
- A rule changes by amending this ADR and the doc together.
