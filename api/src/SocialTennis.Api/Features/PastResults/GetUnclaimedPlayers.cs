using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.PastResults;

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
            .Select(m => new UnclaimedPlayer(m.PlayerId, m.Player.Name, m.Level, m.DoublesRating, m.SinglesRating))
            .ToListAsync(cancellationToken);
        var members = players.Count == 0
            ? []
            : await ClubMembers.Active(db)
                .Where(m => m.ClubId == clubId)
                .OrderBy(m => m.Player.Name)
                .ThenBy(m => m.PlayerId)
                .Select(m => new PastResultNamePlayer(m.PlayerId, m.Player.Name, m.Player.User != null ? m.Player.User.Email : null, m.Level))
                .ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetUnclaimedPlayersResponse(players, members, new PageInfo(players.Count)));
    }
}
