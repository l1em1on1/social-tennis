using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's manager gives a Player a Level in that Club, or takes it away (#340, ADR-0038): the club's grouping, 1 to
/// 5 with 5 the strongest, which says who its Socials are for. For a member or someone asking to join; each Club sets
/// its own, so this leaves the Player's Level in any other Club alone. The holder sees it, and doesn't set it.
/// </summary>
public static class SetClubMemberLevel
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid playerId,
        SetClubMemberLevelRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        // Conditional: a Player who isn't in the Club, or left it meanwhile, is a 404, not a Level for nobody.
        var updated = await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.PlayerId == playerId)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.Level, request.Level), cancellationToken);
        return updated == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
