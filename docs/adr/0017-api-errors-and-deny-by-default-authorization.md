---
status: accepted
---

# API errors and deny-by-default authorization

An endpoint used to be public unless someone remembered to protect it, and each handler chose its own status for a refusal. This repo prefers a rule the framework or the compiler enforces to one a reviewer has to remember.

## Decision

**Authorization**

- **Deny by default.** A fallback policy requires a session on every endpoint. The few open ones say `AllowAnonymous()` where they are mapped.
- **Who may call a route is a named policy on the routing table** (ADR-0010), about the id the route names. A route for Players and managers alike asks the same rule in its handler (ADR-0003).
- **Refused or hidden.** Someone who can see a thing but may not manage it gets 403. Anyone else gets 404, as for a thing they may not know exists.

**Errors**

- **Every error has a ProblemDetails body.**
- **The status says what kind of failure it is:**

| Status | Meaning |
| --- | --- |
| 400 | The request is malformed (shape validation, ADR-0010) |
| 401 | No valid session |
| 403 | Signed in, but not allowed |
| 404 | No such thing, or one the caller may not know exists |
| 409 | Well-formed, but the current state forbids it |
| 429 | Rate limited |

- **A 409 carries a refusal code:** a value of `Domain/RefusalCode`, in the contract, so the web has every code as one type and shows its own words for each (ADR-0042).
- **A 400 carries a code for each field's error,** with the values its words need: `Domain/FieldErrorCode`, in the contract too. Its messages are for a developer. Only a handler no form shows errors from may leave it out (`docs/architecture.md`, "What's wrong with a field").
- **A read may carry the same code** to say what a write would answer, so a page can say why before anyone tries.
- **One order when several refusals apply.** A League Game's writes all ask `Domain/GameRules.cs`, which gives it.
- **Every status an endpoint can answer is in the contract,** so it reaches the generated client.

## Turned down

- **Opt-in authorization, held by a test.** A list of protected endpoints can be forgotten.
- **422 for business rules.** 400 means the request alone is wrong, and 409 that the state forbids it. A third status between them is a judgement made differently each time.
- **Matching on a message's words.** A code is stable, and words aren't.

## Consequences

- `OpenApiContractTests` holds the list of anonymous operations, and fails on a 409 that isn't a refusal or an operation that declares no 401.
- A rule checked against the database that is about the request's shape answers 400 with the validation filter's body, so a form handles both alike.
