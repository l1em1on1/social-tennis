# Clean code

Clean Code's rules for the code written and reviewed here, in the API, the web and their tests (#372, ADR-0043). They are the source's, as written, under "The rules". "Where this repo differs" lists the exceptions the owner chose; where one applies, the exception stands. A rule broken on a line a PR adds or changes is a review finding.

## The rules

These rules guide code generation to produce maintainable, professional-quality code.

## Meaningful Names
- Use intention-revealing names that explain why something exists
- Avoid disinformation and meaningless distinctions (e.g., `data`, `info`, `manager`)
- Use pronounceable, searchable names
- Class names: nouns (e.g., `UserAccount`, `PaymentProcessor`)
- Method names: verbs (e.g., `calculateTotal`, `sendEmail`)
- Avoid mental mapping and encodings (Hungarian notation, prefixes)

## Functions
- Keep functions small (< 20 lines ideal)
- Do one thing only - Single Responsibility Principle
- One level of abstraction per function
- Limit arguments: 0-2 ideal, 3 maximum, avoid flag arguments
- No side effects - function should do what its name says
- Separate commands (change state) from queries (return info)
- Prefer exceptions over error codes

## Comments
- Code should be self-explanatory - avoid comments when possible
- Good comments: legal info, warnings, TODOs, public API documentation
- Bad comments: redundant, misleading, or explaining bad code
- Never comment out code - delete it (version control preserves history)
- If you need a comment, consider refactoring the code instead

## Formatting
- Keep files small and focused
- Vertical formatting: related concepts close together, blank lines separate concepts
- Horizontal formatting: limit line length (80-120 characters)
- Use consistent indentation and team style
- Group related functions together

## Objects and Data Structures
- Objects: hide data behind abstractions, expose behavior through methods
- Data structures: expose data, have minimal behavior
- Law of Demeter: only talk to immediate friends, avoid `a.getB().getC().doSomething()`
- Don't expose internal structure through getters/setters blindly

## Error Handling
- Use exceptions, not return codes or error flags
- Write `try-catch-finally` first when code might fail
- Provide context in exception messages
- Don't return `null` - return empty collections or use Optional/Maybe
- Don't pass `null` as arguments

## Classes
- Small classes: measured by responsibilities, not lines
- Single Responsibility Principle: one reason to change
- High cohesion: class variables used by many methods
- Low coupling: minimal dependencies between classes
- Open/Closed Principle: open for extension, closed for modification

## Unit Tests
- Fast, Independent, Repeatable, Self-validating, Timely (F.I.R.S.T.)
- One assert per test (or one concept)
- Test code quality equals production code quality
- Readable test names that describe what's being tested
- Arrange-Act-Assert pattern

## Code Quality Principles
- **DRY (Don't Repeat Yourself)**: No duplication
- **YAGNI (You Aren't Gonna Need It)**: Don't build for hypothetical futures
- **KISS (Keep It Simple)**: Avoid unnecessary complexity
- **Boy Scout Rule**: Leave code cleaner than you found it

## Code Smells to Avoid
- Long functions or classes
- Duplicate code
- Dead code (unused variables, functions, parameters)
- Feature envy (method more interested in other class)
- Inappropriate intimacy (classes knowing too much about each other)
- Long parameter lists
- Primitive obsession (overusing primitives instead of small objects)
- Switch/case statements (consider polymorphism)
- Temporary fields (class variables only used sometimes)

## Concurrency
- Keep concurrent code separate from other code
- Limit scope of synchronized/locked data
- Use thread-safe collections
- Keep synchronized sections small
- Know your execution models and primitives

## System Design
- Separate construction from use (dependency injection)
- Use factories, builders for complex object creation
- Program to interfaces, not implementations
- Favor composition over inheritance
- Apply design patterns when they simplify, not to show off

## Refactoring
- Refactor continuously, not in big batches
- Always have passing tests before and after
- Small steps: one change at a time
- Common refactorings: Extract Method, Rename, Move, Inline

## Documentation
- Self-documenting code > comments > external docs
- Public APIs need clear documentation
- Include examples in documentation
- Keep docs close to code (ideally in code)

---

**Core Philosophy**: Code is read 10x more than written. Optimize for readability and maintainability, not cleverness.

## Where this repo differs

The owner chose these exceptions on 2026-12-07 (#373). Anything not listed applies as written.

1. **Refusals are values; exceptions are for the unexpected** (ADR-0017, ADR-0042). These are results, not exceptions:
   - a refusal the API means to give, a ProblemDetails response with its `type`;
   - the Game rules' `GameAnswer`;
   - the BFF's notice in the URL.

   A bug, a lost connection or a broken invariant still throws, with a message that names what failed: "PUT /clubs/<id>/join-link failed with 404".
2. **Lines are up to 140 columns,** in the web and the API alike. Prettier enforces it for the web (ADR-0037); for C#, which `dotnet format` sets no width for, the review does.
3. **Endpoints are static classes named for their action** (ADR-0010, `docs/agents/api-endpoints.md`), such as `ArrangeGame`. The name is also the OpenAPI operation id. The argument limit doesn't apply to two things:
   - a handler's parameters, which are what ASP.NET Core binds and injects;
   - a request or response contract's fields. A contract is a positional record, as `docs/agents/api-endpoints.md` prescribes. It's a data structure, and its fields aren't arguments.
4. **One concept per test,** not one assert. Several asserts on one result are fine.
5. **React components are named as nouns,** for what they show (`SubstitutesCard`), as React's convention has it.
6. **One absent thing is a nullable type,** checked by the compiler: `T?` in C# (nullable references are on), `T | null` in TypeScript (`strict` is on). Two cases follow from that:
   - Collections stay empty, never null, where nothing and none mean the same. Where they don't, null is the second state and the doc comment says what it means: a week's own `CourtIds` (null means it uses the Social's courts), or a read that failed.
   - A request contract's optional field binds to null when a JSON body leaves it out (`uint? Version = null` for a first score, ADR-0018).
7. **A boolean that's data is a value, not a flag.** A switch's state or a prop saying what a component shows (`editable`) is fine. A flag argument is a boolean that picks which of two jobs a function does: that one is still split.
8. **Manager is the glossary's role.** A name may carry it for that role (`LeagueManager`, `AssignSocialManager`, CONTEXT.md). Used as a vague suffix for something that handles a thing (`ScoreManager`), it's still flagged.
9. **Comments: avoid them, but keep the why.**
   - A comment that restates the code goes. So does one that a better name or an extracted function can replace: the name comes instead.
   - A comment that gives a reason with no home in the code stays. That covers why a column is Postgres's `xmin` (ADR-0018), a warning, and the library doc a line relies on ("Library docs first", `CLAUDE.md`).
   - Commented-out code is deleted, as the source says.

**Applies as written, though older code predates it: switches.** A switch over an enum or a union gives way to polymorphism when its code is next touched: a type per case, carrying the behaviour.

## Source

From "Clean Code Rules for AI Code Generation" in [luongnv89/claude-howto](https://github.com/luongnv89/claude-howto/blob/main/clean-code-rules.md), as written, without its trailer of tool versions and model names. It's under the MIT License:

> Copyright (c) 2024 luongnv89
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
