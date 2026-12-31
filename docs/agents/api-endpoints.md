# API endpoints

How endpoints are built in `api/src/SocialTennis.Api/` (ADR-0010). **One endpoint is one static class in one file, holding only `HandleAsync`.** Routes live in the feature's endpoints class, as method groups.

## Layout

```
api/src/SocialTennis.Api/
├── Features/<Feature>/
│   ├── <Feature>Endpoints.cs   routing table: MapGroup, every route, verb, filter, policy
│   ├── <EndpointName>.cs       one file per endpoint, HandleAsync only
│   └── Contracts/
│       └── <RecordName>.cs     one file per request/response record
├── Contracts/                  shared across features: PageInfo, SetScore, LeagueManagerName, Refusals, FieldErrors
├── Access/  Authentication/  Roles/  Membership/  Accounts/
├── Email/  Notifications/  Words/  Jobs/
├── Validation/  OpenApi/  Json/
├── Data/  Domain/  Migrations/
```

- `Features/<Feature>/` is the vertical slice: its top level is exactly the HTTP surface. Cross-cutting code (an auth scheme, options, a helper) gets its own top-level folder.
- The top-level `Contracts/` takes only records identical across features by construction, like `PageInfo` (ADR-0010), and the two helpers that answer with one: `Refusals` (`RefusalProblem`) and `FieldErrors` (`FieldError`).
- Namespaces follow folders: `Features/Auth/Contracts/` is `SocialTennis.Api.Features.Auth.Contracts`.

## Adding an endpoint

1. **`Features/<Feature>/<EndpointName>.cs`**: a static class named like the file, with one member, `HandleAsync`. No verb, path, filter or `WithName` here.
2. **Contracts**: one record per file in the feature's `Contracts/` folder (always a folder, even for one record), named like the file.
3. **`HandleAsync`** holds the logic and takes its dependencies as parameters (`TennisDbContext`, options, `TimeProvider`, `CancellationToken`). Extract a service only when a second caller appears. `CancellationToken` is the last parameter of every method that takes one, and is required. The exception is a handler with optional query parameters (`offset`, `limit`, …): C# allows no required parameter after an optional one, so its token keeps `= default` (owner, 2026-12-16, #568).
4. **The route**, in `<Feature>Endpoints.cs`, as a method group, with its validator and its name. `Features/Auth/AuthEndpoints.cs` has the shape:

   ```csharp
   group.MapPost("/magic-link", RequestMagicLink.HandleAsync)
       .AllowAnonymous()
       .ValidatesBody<MagicLinkRequest, MagicLinkRequest.Validator>()
       // … its rate limit and the statuses the union doesn't describe
       .WithName(nameof(RequestMagicLink));
   ```

5. **An integration test** over HTTP.
6. **Regenerate the TypeScript client** and commit it: README, "Regenerate the TypeScript API client".

A new feature adds `<Feature>Endpoints.cs` with its `MapGroup` prefix and one line in `Program.cs`, appended: registration order is path order in the OpenAPI document and the client.

## Return types

Return `TypedResults` unions, e.g. `Task<Results<Ok<RedeemMagicLinkResponse>, UnauthorizedHttpResult>>`. The union is what puts each status and schema into the OpenAPI document and the client; `IResult` leaves the client blind.

**A rule that refuses the request** answers through `Refusals`, with a `RefusalCode` (ADR-0017): `return Refusals.Conflict(RefusalCode.StageClosed, "…")`. A new reason is a new value of `RefusalCode`. The route declares its 409 with `.ProducesRefusal()`, never `.ProducesProblem(409)`.

## The same case, the same answer

- **A create answers 201 with the new thing's id in its body, and a `Location` to its own GET where it has one:** `TypedResults.Created($"/leagues/{league.Id}", …)`, as `CreateClub`, `CreateLeague` and `CreateSocial` do. With no GET to point at, `TypedResults.Created((string?)null, …)`: a 201's `Location` names where the new thing is read (RFC 9110, "201 Created"; the ASP.NET Core docs' `Created`). The web reads the body.
- **A DELETE of something already gone changes nothing: 204.** 404 is for what the route is under (its Club, court, League, Team, Game or Social) not being there, or not being the caller's to see, as a Player in the route the User doesn't hold.
  - **Permanent deletion of a League or Social by an Admin** answers 404 for a missing competition or a club mismatch. The confirmation names a particular competition and the Admin must know if someone else already removed it. The same response covers both cases.
- **An enum is on the wire as it's declared,** in PascalCase: `[JsonConverter(typeof(JsonStringEnumConverter<T>))]` on the enum. Kebab-case (`Json/KebabCaseEnumConverter.cs`) is for a problem's codes: `RefusalCode`, which is its `type`, `GameOperationAnswer`, which carries the same ones, and `FieldErrorCode`.
- **A date in a message** is `Validation/MessageDate.cs`'s.

## The acting Player

A request made as one of the User's Players names that Player in the route, as `{playerId}`, never in the body or the query. Under the thing it's about, the path goes through the Player: `/games/{gameId}/players/{playerId}/score`, `/leagues/{leagueId}/players/{playerId}/withdrawal`; a Player's own things start with them, `/players/{playerId}/…`; and where a collection is keyed by its Player, the key is the Player: `/leagues/{leagueId}/join-requests/{playerId}`, a Social week's `replies/{playerId}`.

Where a manager may make the same request as no Player, that's an endpoint of its own on the path without the Player, named for it (`NameSubstituteAsManager`), which hands the Player's endpoint none. The handler answers 404 for a Player the User doesn't hold: a Player who isn't theirs is one they can't see. Most check it first, with `Access/HeldPlayers.cs`. `AskToWithdraw`, `CancelWithdrawal`, `TakeBackLeagueJoinRequest`, `SetAvailability` and `ReplyToSocialSession` check it in their own read, under their lock, and `MarkTie` and `LeaveClub` in their own read, before their lock.

## Validation

FluentValidation, in the filter (ADR-0010). The validator is a `Validator` class nested in the request record, in that record's file, as in `Features/Auth/Contracts/MagicLinkRequest.cs`:

```csharp
public record MagicLinkRequest(string Email, string? Join = null)
{
    public sealed class Validator : AbstractValidator<MagicLinkRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Email).ValidEmailAddress();
            RuleFor(request => request.Join)
                .Must(JoinCodes.IsWellFormed)
                .When(request => request.Join is not null)
                .WithMessage(JoinCodes.ShapeMessage)
                .OverridePropertyName("join");
        }
    }
}
```

- A rule several contracts share is written once: `ValidEmailAddress` (`Authentication/EmailAddress.cs`) sets the wire name itself, and `Validation/` holds the shared checks.

- Attach it with `.ValidatesBody<TRequest, TRequest.Validator>()`, which also declares the 400 in the OpenAPI document. Use it rather than `AddEndpointFilter<ValidationFilter<,>>()`.
- **`.OverridePropertyName("wireName")` on every rule**, so errors carry the JSON name.
- **A rule a member can break gets a `FieldErrorCode`:** `.WithProblem(new FieldProblem(code, "…"))` in a validator (`Validation/FieldProblemRules.cs`), `FieldErrors.Problem("wireName", problem)` in a handler. The message is for a developer; the web has the words for the code (`web/src/words/field-errors.ts`), so pass the values they need, such as the limit. A plain `.WithMessage` goes out as `invalid`: right for what the form can't send.
- **No constructor parameters** (the `new()` constraint): anything needing the database, configuration or the user is a rule for `HandleAsync`.
- **Validators only check.** Normalising (trimming, lower-casing) happens in `HandleAsync`; trimming to decide acceptability is fine.
- A validator checks what the request alone answers: length, format, required, ranges.
- **The API accepts numbers only as JSON numbers,** never as text (`NumberHandling` in `Program.cs`), so the contract types each integer `number`. A body that doesn't bind, such as a number sent as text, gets a 400 problem on every route, `.ValidatesBody` or not, naming the field when it's a value of the wrong type (`Validation/BindingFailures.cs`). That 400 is written here once, not declared on each route's OpenAPI entry (owner, 2026-12-16).

## Naming

- One identifier from file to client: class name = file name = `.WithName(nameof(TheClass))` = OpenAPI `operationId` = the key in `web/src/lib/api/schema.d.ts`.
- A contract is named for its endpoint plus `Request` or `Response` (`GetCurrentUserResponse`), without stuttering: `RequestMagicLink` takes `MagicLinkRequest`.
- Renaming a contract moves its OpenAPI schema key: regenerate the client in the same commit.

## List endpoints

An envelope, never a bare array (ADR-0010), named for its endpoint like any contract (`Features/Clubs/Contracts/GetClubsResponse.cs`):

```csharp
public record GetClubsResponse(IReadOnlyList<ClubSummary> Clubs, PageInfo Page);
```

- The collection is named for the resource (`Clubs`), and each envelope is written by hand, so a list can carry its own list-level fields.
- `Page` (`PageInfo`, shared) is on every list, even one that can't grow. `Total` counts the items matching the query, whatever the paging window.
- The element is its own record (`ClubSummary`), separate from any single-item response, so the two can diverge.
- `OpenApiContractTests.No_endpoint_returns_a_bare_array` enforces the envelope. Sharing shape through record inheritance doesn't reach the wire: the derived schema is emitted flat.

## Route groups

The endpoints class owns the prefix. Map the group root with the empty pattern: `MapGet("", …)` under `MapGroup("/clubs")` is `/clubs` (`"/"` would be `/clubs/`).

## Authorization

The API denies by default (ADR-0017): every route needs a signed-in User, and its 401 is added to the OpenAPI document for you, with a 403 if it names a policy.

- **A public route** says `.AllowAnonymous()` in the routing table and is added to `AnonymousOperations` in `OpenApiContractTests`, the reviewed list of what is public.
- **A route that needs a role** names a policy in the routing table (`Authentication/Policies.cs`). A manager policy is about what the route names, so its route has that id: `{clubId}`, `{leagueId}`, `{gameId}` or `{socialId}`. It answers 403 to a caller who can see the thing and 404 to one who can't (ADR-0017, ADR-0003); both are declared for you.
- **A route for Players and managers both** asks `Access/ManagerAccess` in its handler, beside the Player's own check; never a role claim.
- **Every new operation** is added to the table in `ManagerAccessTests`, which says who may call it.
- **A status the `Results<>` union doesn't describe** is declared in the routing table, as `RedeemMagicLink`'s 401 is with `.ProducesProblem(...)`.

## Queries

- **A query that loads more than one collection says how,** as a single query or split: `AsSplitQuery()` when two of its collections are siblings, `AsSingleQuery()` when they only nest. A query with one collection says neither. Siblings in one query multiply each other's rows, while nested ones don't. A split query costs a round trip per collection (EF Core docs, "Single vs. Split Queries"). The integration tests turn EF Core's warning for a query that says neither into an error (`AuthTestFactory`).
- **A paged query stays single,** siblings or not, as `GetUsers` does. Each split query reads at its own moment, with no transaction across them, so a row added or deleted between them shifts the page in the later ones. A collection's rows then go missing, or land on the wrong parent.

## Time

Take `TimeProvider` as a parameter and call `GetUtcNow()` (ADR-0016), so a test can set the clock.

## Testing

- Integration tests over HTTP against real Postgres: the seam for anything touching the database, with no in-memory or fake EF provider.
- `SocialTennis.Api.UnitTests` is for pure logic only: **if it needs a `DbContext`, it doesn't go there.** Validators and helpers like `Tokens` do.
- Validator tests use FluentValidation's `TestHelper` with the wire name: `ShouldHaveValidationErrorFor("email")`.
