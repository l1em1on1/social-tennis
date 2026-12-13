using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's manager sets a member's Rating in that Club by hand. This is the only writer of Rating there is: nothing
/// derives it from Level, results or Scores (ADR-0007). Each Club rates its own members (ADR-0044), so this leaves the
/// Player's Rating in any other Club alone. The holder doesn't see it.
/// </summary>
public static class SetClubMemberRating
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid playerId,
        SetClubMemberRatingRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        // Conditional: a Player who isn't a member, or left meanwhile, is a 404, not a Rating for nobody. Someone asking
        // to join is rated once they're let in (ADR-0007).
        var updated = await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.PlayerId == playerId && m.Status == ClubMembershipStatus.Active)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.Rating, request.Rating), cancellationToken);
        return updated == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
