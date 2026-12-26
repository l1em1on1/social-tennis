using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs;

public static class GrantLeagueManagerRole
{
    public static Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid userId,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken) =>
        ClubRoleGrant.GiveAsync(ClubRoleKind.LeagueManager, clubId, userId, db, clock, cancellationToken);
}
