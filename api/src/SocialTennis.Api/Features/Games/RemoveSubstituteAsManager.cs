using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// <see cref="RemoveSubstitute"/> by a manager of the League acting as no Player. The same answers, and not running the
/// League is a 403 <c>not-on-side</c>.
/// </summary>
public static class RemoveSubstituteAsManager
{
    public static Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid replacedPlayerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        Notifier notifier,
        CancellationToken cancellationToken) =>
        RemoveSubstitute.HandleAsync(gameId, null, replacedPlayerId, user, db, access, notifier, cancellationToken);
}
