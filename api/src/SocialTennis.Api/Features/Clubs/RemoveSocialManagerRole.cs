using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs;

public static class RemoveSocialManagerRole
{
    public static Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid userId,
        TennisDbContext db,
        CancellationToken cancellationToken) =>
        ClubRoleGrant.TakeAsync(ClubRoleKind.SocialManager, clubId, userId, db, cancellationToken);
}
