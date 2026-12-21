using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// A Club's unclaimed Players, for its managers only: those its saved Past results made, by name, with their Level and
/// Rating, for a manager to give each to the person by email (<see cref="ClaimUnclaimedPlayer"/>).
/// </summary>
public static class GetUnclaimedPlayers
{
    public static async Task<Results<Ok<GetUnclaimedPlayersResponse>, NotFound>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var players = await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Unclaimed)
            .OrderBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new UnclaimedPlayer(m.PlayerId, m.Player.Name, m.Level, m.WorkedOutRating))
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetUnclaimedPlayersResponse(players, new PageInfo(players.Count)));
    }
}
