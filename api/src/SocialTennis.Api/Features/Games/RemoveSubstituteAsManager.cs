using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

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
