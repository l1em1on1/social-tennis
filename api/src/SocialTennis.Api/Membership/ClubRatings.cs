using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Membership;

/// <summary>
/// Players' Ratings in one Club, as its draws and proposed ladders read them. Each Club rates its own members
/// (ADR-0044), so a Player's Rating is their membership's there, and the Club's switch says whether it counts
/// (<see cref="InUse"/>).
/// </summary>
internal sealed class ClubRatings(IReadOnlyDictionary<Guid, int> byPlayer)
{
    /// <summary>These Players' Ratings in the Club, in one command.</summary>
    public static async Task<ClubRatings> ReadAsync(
        TennisDbContext db, Guid clubId, IEnumerable<Guid> playerIds, CancellationToken cancellationToken)
    {
        var ids = playerIds.Distinct().ToList();
        var club = await db.Clubs
            .Where(c => c.Id == clubId)
            .Select(c => new
            {
                c.UsesWorkedOutRating,
                Members = db.ClubMemberships
                    .Where(m => m.ClubId == clubId && ids.Contains(m.PlayerId))
                    .Select(m => new { m.PlayerId, m.WorkedOutRating, m.Level })
                    .ToList(),
            })
            .SingleAsync(cancellationToken);
        return new(club.Members.ToDictionary(m => m.PlayerId, m => InUse(club.UsesWorkedOutRating, m.WorkedOutRating, m.Level)));
    }

    /// <summary>
    /// A Player's Rating in the Club: one with no membership, who has left it or was never in it, has no Level there,
    /// so counts as <see cref="RatingReplay.Start"/>, switch on or off.
    /// </summary>
    public int Of(Guid playerId) => byPlayer.GetValueOrDefault(playerId, RatingReplay.StartOf(null));

    /// <summary>A Team's or a pair's Rating: its Players' average (ADR-0007).</summary>
    public double AverageOf(IEnumerable<Guid> playerIds) => playerIds.Select(id => (double)Of(id)).DefaultIfEmpty().Average();

    /// <summary>
    /// The Rating a Club counts for someone, by its switch (<see cref="Club.UsesWorkedOutRating"/>). Off, their Level's
    /// start (<see cref="RatingReplay.StartOf"/>). On, the one worked out from results, or until the first run after they
    /// joined, their Level's start, as the replay starts them. A guest's Level is the one given on the week.
    /// </summary>
    public static int InUse(bool usesWorkedOut, int? workedOut, int? level) =>
        usesWorkedOut && workedOut is { } worked ? worked : RatingReplay.StartOf(level);
}
