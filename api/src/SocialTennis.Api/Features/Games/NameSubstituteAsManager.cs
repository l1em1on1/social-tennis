using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// <see cref="NameSubstitute"/> by a manager of the League acting as no Player, for a Player who doesn't use the app.
/// The same answers, and not running the League is a 403 <c>not-on-side</c>.
/// </summary>
public static class NameSubstituteAsManager
{
    public static Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid replacedPlayerId,
        NameSubstituteRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken) =>
        NameSubstitute.HandleAsync(gameId, null, replacedPlayerId, request, user, db, access, notifier, clock, cancellationToken);
}
