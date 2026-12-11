---
status: accepted, superseded in part by ADR-0034
---

# The API denies by default, and business-rule failures are ProblemDetails with a fixed status vocabulary

**Authorization is deny-by-default.** A fallback policy requires a signed-in User on every endpoint that declares nothing else; the few anonymous routes (requesting and redeeming a magic link, `/health`, the OpenAPI document) opt out with `AllowAnonymous()`. Roles are named policies (`Manager`, `Admin`) attached in the feature's routing table (ADR-0010), never an `if` inside a handler. Before this, an endpoint was public unless someone remembered `RequireAuthorization()`, and `GET /clubs` was. This repo prefers rules the compiler or the framework enforces over rules a reviewer has to remember (ADR-0011, ADR-0012); the fallback policy is that for authorization, per the ASP.NET Core docs ("secure by default").

**Every error has a ProblemDetails body**, and the status says what kind of failure it is:

| Status | Meaning | Example |
| --- | --- | --- |
| 400 | The request is malformed: shape validation (ADR-0011) | A Set with negative games |
| 401 | No valid session | Expired session token |
| 403 | Signed in, but not allowed | A Player calling a Manager endpoint; editing another User's Player |
| 404 | No such resource, or one the caller may not know exists | A League at a Club the Player isn't in |
| 409 | Well-formed, but the current state forbids it | Starting a League twice; closing a Stage with a non-empty queue; a stale Score edit (ADR-0018) |
| 429 | Rate limited | Repeated magic-link requests |

A 409 carries a stable machine-readable `type` (e.g. `stage-queue-not-empty`), so the web app can show a specific message without matching on English text. Every status a handler can return is in its `Results<>` union or declared in the routing table, so it reaches the generated client. A contract test asserts that every operation outside an explicit anonymous allow-list declares 401.

## Considered Options

- **422 for business-rule failures** — rejected: 400 already means "the request alone is wrong" and 409 "the request is fine but the state isn't". A third code for the gap between them is a judgement call made differently in each ticket.
- **Opt-in authorization, enforced by a test** — rejected as the primary mechanism: a test that lists protected endpoints can be forgotten. The contract test is kept as a second line, since it also keeps the 401 in the client.

## Consequences

Integration tests sign in before calling anything but the anonymous routes. Rules validated against the database (Score format against the League, #38) answer 400 with the same `errors` dictionary shape as the validation filter, so a form handles both the same way.

**Accepted (2026-11-19):** built in #57 (fallback policy, ProblemDetails, the anonymous-call check in `OpenApiContractTests`), with the first stable 409 `type`s in #102. The fallback policy and that check enforce it.

**Amended (2026-11-25): one rule for managers, about what the route names (#110).** "Roles are named policies, never an `if` inside a handler" left out routes that are for a League's Players and for its managers: four handlers checked the Manager claim themselves. There is now one rule, `Access/ManagerAccess`, for what a User may do as a manager with a Club, League, Game or Player.

- **The named policies ask it**, each about the id in its route, through one authorization handler. A policy on a route without that id throws, rather than refusing or letting in.
- **A handler whose route is for Players too asks the same rule**, never a role.
- **`ManagerAccessTests` lists every operation with who may call it**, and checks each kind of caller against the table, stopping each request once authorization has answered. A new operation fails it until it is listed. This replaces "a test that lists protected endpoints can be forgotten" as the worry: the list is complete or the test fails.
- The 403 of a policy reaches the contract from the same metadata as the 401.
- **Considered:** endpoint filters on the route groups. They run after model binding, and outside the place where the API already denies by default.

**Amended (2026-11-25, with ADR-0034): a manager policy's refusal is a 403 or a 404 by what the caller can see.** A member of the Club, a participant in the League, or anyone with a role there gets 403; anyone else gets 404, as for a thing they may not know exists. `Access/HidingAuthorizationResultHandler` turns the refusal into the status, and both statuses reach the contract from the policies. `Policies.Manager` is gone: every manager policy is now about what the route names.

**Amended (2026-12-05): one order when a Game's write is refused for more than one reason (#289).** The seven writes to a League Game's result or arrangement (enter, correct, record and override its Score, mark it not played and undo that, arrange it) each read the Game once under the League's results lock (`GameScores.LockAsync`) and ask one rule, `Domain/GameRules.cs`, before they write. Before, each handler checked in its own order, so one state got different answers. When several refusals apply, the Game's own state comes before its Stage's, most specific first:

1. Not theirs to do: 403 `not-in-game` on a Player's route; on a Manager's route the policy answers before the handler runs.
2. `not-played`.
3. `already-scored` or `not-scored`.
4. `side-withdrawn`: arranging only.
5. `stage-closed`.

- **Three answers changed.** Arranging a scored Game in a closed Stage is `already-scored`, and entering, recording or arranging a not-played Game in a closed Stage is `not-played` (both were `stage-closed`). Correcting or overriding a not-played Game is `not-played` (was `not-scored`).
- **One is new.** Arranging a Game with a withdrawn Side (#21) is a 409 `side-withdrawn`. Its Score still goes in: a Game played before the Withdrawal was accepted may still need it.
- **Already so comes after every refusal.** Marking a Game not played again, or undoing it on one that isn't marked, changes nothing and answers 204, as before.
- **A route that gives a `type` no other route does names its types in the contract.** `.ProducesProblemTypes(409, …)` (`OpenApi/ProblemTypesExtensions`) declares the response as `ProducesProblem` does and lists the types in its description: arranging, for `side-withdrawn`.
- `GameRulesTests` checks the rule cell by cell. Each endpoint keeps one HTTP refusal test, and the race and version tests stay.

**Amended (2026-12-06): a read says which `type` a write would give (#289).** A League Game's Match read (`GET /games/{gameId}`) carries `operations`: for each of the seven writes above that the User has a role for, `permitted`, `already-so`, or the `type` of the 409 the write would give, from the same rule (`Contracts/GameOperations`). An operation they have no role for is null.

- **A 409's `type` is also a value in a 200 body**, so the web can show why before anyone tries, with the words it shows for the 409. It is as stable there as in the problem.
- **Each of the seven routes names its 409 types** with `.ProducesProblemTypes`, not only the route with a type of its own: the rule's order, then `score-changed` where a version is checked.

**Amended (2026-12-11): the codes are in the contract (#372).** A `type` was a string at each place that sent it, so the web couldn't know one had been renamed. Each is now a value of `Domain/RefusalCode`, sent through `Contracts/Refusals`, and every 409 in the contract is a `RefusalProblem`, whose `type` is that enum.

- **One list for the whole API,** not one for each route: the web's words tables are shared between routes, so a list for each would check little more. `.ProducesRefusal(…)` still names a route's own codes in its description. It replaces `.ProducesProblemTypes`.
- **Removing an Admin's role says why too:** `admin-by-setting` or `last-admin`, as deleting them does. It was the one 409 with no `type`.
