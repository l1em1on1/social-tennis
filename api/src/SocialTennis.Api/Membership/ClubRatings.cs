using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Membership;

/// <summary>Each Club rates its own members, and its switch says which Rating counts (<see cref="InUse"/>).</summary>
internal sealed class ClubRatings(IReadOnlyDictionary<Guid, int> byPlayer)
{
    public static async Task<ClubRatings> ReadAsync(
        TennisDbContext db, Guid clubId, GameKind kind, IEnumerable<Guid> playerIds, CancellationToken cancellationToken)
    {
        var ids = playerIds.Distinct().ToList();
        var club = await db.Clubs
            .Where(c => c.Id == clubId)
            .Select(c => new
            {
                c.UsesWorkedOutRating,
                Members = db.ClubMemberships
                    .Where(m => m.ClubId == clubId && ids.Contains(m.PlayerId))
                    .Select(m => new { m.PlayerId, WorkedOut = kind == GameKind.Singles ? m.SinglesRating : m.DoublesRating, m.Level })
                    .ToList(),
            })
            .SingleAsync(cancellationToken);
        return new(club.Members.ToDictionary(m => m.PlayerId, m => InUse(club.UsesWorkedOutRating, m.WorkedOut, m.Level)));
    }

    /// <summary>
    /// A Player's Rating in the Club: one with no membership, who has left it or was never in it, has no Level there,
    /// so counts as <see cref="RatingScale.Middle"/>, switch on or off.
    /// </summary>
    public int Of(Guid playerId) => byPlayer.GetValueOrDefault(playerId, RatingScale.StartOf(null));

    public double AverageOf(IEnumerable<Guid> playerIds) => playerIds.Select(id => (double)Of(id)).DefaultIfEmpty().Average();

    /// <summary>On, but not worked out yet, it's their Level's start, as the replay starts them.</summary>
    public static int InUse(bool usesWorkedOut, int? workedOut, int? level) =>
        usesWorkedOut && workedOut is { } worked ? worked : RatingScale.StartOf(level);
}
