using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Clubs;

public static class GetClubRatings
{
    public static async Task<Results<Ok<GetClubRatingsResponse>, NotFound>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (await db.Clubs.Where(c => c.Id == clubId).Select(c => c.Name).SingleOrDefaultAsync(cancellationToken) is not { } name)
        {
            return TypedResults.NotFound();
        }

        var players = await ClubMembers.Rated(db)
            .Where(m => m.ClubId == clubId)
            .OrderBy(m => m.DoublesRating == null)
            .ThenByDescending(m => m.DoublesRating)
            .ThenBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new RatedClubPlayer(
                m.PlayerId,
                m.Player.Name,
                m.Status == ClubMembershipStatus.Unclaimed,
                m.Level,
                new ClubRatingFromResults(m.DoublesRating, m.DoublesResults, m.DoublesLastRatedOn),
                new ClubRatingFromResults(m.SinglesRating, m.SinglesResults, m.SinglesLastRatedOn)))
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetClubRatingsResponse(name, players, new PageInfo(players.Count)));
    }
}
