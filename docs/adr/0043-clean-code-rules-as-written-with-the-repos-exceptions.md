---
status: accepted
---

# Clean Code's rules, as written, with this repo's exceptions

The owner asked on 2026-12-06 for the clean-code rules in luongnv89/claude-howto's `clean-code-rules.md` (MIT) to be rules here, for agents writing code and for the CI review, and for the code to be reviewed against them (#372).

A first draft adapted the rules to the code as it stood. Five review rounds narrowed it further, each time where a rule, read strictly, flagged code built that way on purpose. On 2026-12-07 the owner chose instead to take the source as written and list the exceptions. They chose each exception from before-and-after examples of the code it would change (#373).

## Decision

- **`docs/agents/clean-code.md` holds the source's rules as written,** without the trailer of tool versions and model names, then "Where this repo differs". `CLAUDE.md` points to it.
- **The exceptions,** each for a decision already made or an idiom of the language:
  - refusals are values (ADR-0017, ADR-0042);
  - lines up to 140 columns in the web and the API alike: Prettier enforces it for the web (ADR-0037), and the review for C#;
  - endpoints are static classes named for their action, and their handlers take what ASP.NET Core binds (ADR-0010);
  - a contract record's fields aren't arguments (`docs/agents/api-endpoints.md`);
  - one concept per test;
  - React components are named as nouns;
  - one absent thing is a nullable type, with request contracts' optional fields. A collection is empty rather than null, unless null is a second state its doc comment names (a week's own `CourtIds`, a read that failed);
  - a boolean that's data is a value, not a flag;
  - Manager is the glossary's role (CONTEXT.md);
  - comments that give a reason stay.
- **Not an exception: switches.** The source's rule applies: a switch over an enum or a union gives way to polymorphism when its code is next touched.
- **The CI review checks the rules on the lines a PR adds or changes** (`review.yml`). Older code is #372's review: area by area, read-only, its findings on #372 for the owner to pick from. Restating comments go in the same pass.
- **The source's MIT notice is kept in the doc,** since it's a verbatim copy.

## Consequences

- Older code doesn't match the rules yet. It changes when touched, or through #372's fixes.
- An exception is changed by amending this ADR and the doc together.
