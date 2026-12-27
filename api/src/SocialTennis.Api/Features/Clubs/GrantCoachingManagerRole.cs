using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs;

public static class GrantCoachingManagerRole
{
    public static Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid userId,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken) =>
        ClubRoleGrant.GiveAsync(ClubRoleKind.CoachingManager, clubId, userId, db, clock, cancellationToken);
}
