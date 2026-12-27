using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>The Leagues they ran are kept, and theirs again if the role is given back.</summary>
public static class RemoveLeagueManagerRole
{
    public static Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid userId,
        TennisDbContext db,
        CancellationToken cancellationToken) =>
        ClubRoleGrant.TakeAsync(ClubRoleKind.LeagueManager, clubId, userId, db, cancellationToken);
}
