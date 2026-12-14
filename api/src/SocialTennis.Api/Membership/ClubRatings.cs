using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Membership;

/// <summary>
/// Players' Ratings in one Club. Each Club rates its own members (ADR-0044), so a Player's Rating is their membership's
/// there, and one with no membership, who has left it or was never in it, reads <see cref="Player.DefaultRating"/>, as
/// anyone new does.
/// </summary>
internal sealed class ClubRatings(IReadOnlyDictionary<Guid, int> byPlayer)
{
    /// <summary>These Players' Ratings in the Club, in one command.</summary>
    public static async Task<ClubRatings> ReadAsync(
        TennisDbContext db, Guid clubId, IEnumerable<Guid> playerIds, CancellationToken cancellationToken)
    {
        var ids = playerIds.Distinct().ToList();
        return new(await db.ClubMemberships
            .Where(m => m.ClubId == clubId && ids.Contains(m.PlayerId))
            .Select(m => new { m.PlayerId, m.Rating })
            .ToDictionaryAsync(m => m.PlayerId, m => m.Rating, cancellationToken));
    }

    /// <summary>A Player's Rating in the Club.</summary>
    public int Of(Guid playerId) => byPlayer.GetValueOrDefault(playerId, Player.DefaultRating);

    /// <summary>A Team's or a pair's Rating: its Players' average (ADR-0007).</summary>
    public double AverageOf(IEnumerable<Guid> playerIds) => playerIds.Select(id => (double)Of(id)).DefaultIfEmpty().Average();
}
