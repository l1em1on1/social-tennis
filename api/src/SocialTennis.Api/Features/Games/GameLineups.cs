using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

/// <summary>Reads a Game's <see cref="GameLineup"/> (#11): the one place that turns its Sides into Players.</summary>
public static class GameLineups
{
    /// <summary>The lineup of a Game; empty for no such Game.</summary>
    public static async Task<GameLineup> OfAsync(TennisDbContext db, Guid gameId, CancellationToken cancellationToken)
    {
        var regulars = await db.GameSides
            .Where(s => s.GameId == gameId)
            .SelectMany(s => s.Team.Members.Select(m => new
            {
                s.Side,
                s.TeamId,
                m.PlayerId,
                m.Player.Name,
                m.Player.UserId,
                Withdrawn = s.Team.WithdrawnAt != null,
                m.JoinedAt,
            }))
            .OrderBy(e => e.Side)
            .ThenBy(e => e.TeamId)
            .ThenBy(e => e.JoinedAt)
            .ThenBy(e => e.PlayerId)
            .ToListAsync(cancellationToken);
        return new GameLineup([.. regulars.Select(e => new GameLineup.Entry(e.Side, e.TeamId, e.PlayerId, e.Name, e.UserId, e.Withdrawn))]);
    }
}
