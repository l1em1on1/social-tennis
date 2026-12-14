---
status: accepted
---

# API conventions: a class per endpoint, validation, list envelopes

The API's endpoints began as lambdas in one file. They needed a shape that stays readable at a hundred endpoints, and that keeps the OpenAPI document true, since the web's client is generated from it (ADR-0001). The recipe is `docs/agents/api-endpoints.md`.

## Decision

**Endpoints**

- **One static class per endpoint,** in its feature's folder, with one `HandleAsync`.
- **Routing is apart from handling.** A feature's routes, filters and policies are in its `<Feature>Endpoints.cs`, so its HTTP surface reads in one place. Handlers are passed as method groups, so the compiler checks the wiring.
- **No service layer.** A handler takes its dependencies as parameters and holds its own logic. Shared code is taken out when a second caller appears.
- **Contracts are records of their own.** No endpoint returns an entity.

**Validation**

- **FluentValidation, in a validator nested in the request contract.** The rules sit with the record they check.
- **The routing table names both types** (`ValidatesBody<TRequest, TValidator>`), in one call that adds the filter and declares the 400. A contract marked for validation with no validator doesn't compile.
- **A validator takes no dependencies.** It is constructed, not injected, so it can't touch the database. A rule that needs the database, configuration or the caller is the handler's.
- **Error keys are wire names,** set beside each rule.

**Lists**

- **A list endpoint returns an envelope,** never a bare array: a collection named for the domain, and a `page` block that is the same everywhere (`Contracts/PageInfo.cs`).
- **Each envelope is its endpoint's own,** so a list can gain a fact of its own.
- **A list's element is a record of its own,** not a single-item response, so enriching a detail view never widens every row. `GET /socials` is the one exception, and its contract says why.
- **`OpenApiContractTests` enforces it** on the generated document, since no type can.

## Turned down

- **The route declared inside each endpoint class.** It scatters a feature's surface over as many files as it has endpoints.
- **MediatR.** A class per endpoint is already the isolation it sells. It would also break the inference from `TypedResults` to OpenAPI.
- **Assembly scanning** for handlers or validators. A renamed one fails silently, at run time.
- **.NET's built-in `AddValidation()`.** It finds validators by source generation, so one that stops being found accepts bad input, and nothing at the route says a body is validated.
- **A generic `ListResponse<T>` or a base record.** No endpoint could carry its own list-level fact, and C# inheritance doesn't reach the wire.

## Consequences

- A route and its handler are in different files. That is the price of the routing table.
- The list rule is held by a test, not the compiler.
