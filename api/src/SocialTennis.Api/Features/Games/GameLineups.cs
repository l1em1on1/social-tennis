using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

/// <summary>Reads a Game's <see cref="GameLineup"/>: the one place that turns its Sides into Players.</summary>
public static class GameLineups
{
    /// <summary>The lineup of a Game; empty for no such Game.</summary>
    public static async Task<GameLineup> OfAsync(TennisDbContext db, Guid gameId, CancellationToken cancellationToken) =>
        (await OfAsync(db, [gameId], cancellationToken))[gameId];

    /// <summary>The lineups of several Games in three queries, by Game; an empty one for an id that isn't a Game.</summary>
    public static async Task<IReadOnlyDictionary<Guid, GameLineup>> OfAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> gameIds, CancellationToken cancellationToken)
    {
        var regulars = await db.GameSides
            .Where(s => gameIds.Contains(s.GameId))
            .SelectMany(s => s.Team.Members.Select(m => new
            {
                s.GameId,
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
        var substitutes = await db.GameSubstitutes
            .Where(s => gameIds.Contains(s.GameId))
            .Select(s => new { s.GameId, s.ReplacedPlayerId, s.SubstitutePlayerId, s.SubstitutePlayer.Name, s.SubstitutePlayer.UserId })
            .ToListAsync(cancellationToken);
        var recorded = await db.GamesPlayed
            .Where(p => gameIds.Contains(p.GameId))
            .Select(p => new
            {
                p.GameId,
                p.Side,
                p.TeamId,
                p.PlayerId,
                p.Player.Name,
                p.Player.UserId,
                Withdrawn = p.Team.WithdrawnAt != null,
                p.ReplacedPlayerId,
                Replaced = p.ReplacedPlayer == null ? null : p.ReplacedPlayer.Name,
            })
            .ToListAsync(cancellationToken);

        return gameIds.Distinct().ToDictionary(
            gameId => gameId,
            gameId =>
            {
                var onTeams = regulars
                    .Where(e => e.GameId == gameId)
                    .Select(e => new GameLineup.Entry(e.Side, e.TeamId, e.PlayerId, e.Name, e.UserId, e.Withdrawn))
                    .ToList();
                // Who played, in the order of the regulars they were or stood in for; anyone no longer on the Team last.
                var order = onTeams.Select((e, index) => (e.PlayerId, index)).ToDictionary(p => p.PlayerId, p => p.index);
                var played = recorded
                    .Where(p => p.GameId == gameId)
                    .OrderBy(p => p.Side)
                    .ThenBy(p => order.GetValueOrDefault(p.ReplacedPlayerId ?? p.PlayerId, int.MaxValue))
                    .ThenBy(p => p.TeamId)
                    .ThenBy(p => p.PlayerId)
                    .Select(p => new GameLineup.Entry(p.Side, p.TeamId, p.PlayerId, p.Name, p.UserId, p.Withdrawn, p.ReplacedPlayerId, p.Replaced))
                    .ToList();
                return new GameLineup(
                    onTeams,
                    [
                        .. substitutes
                            .Where(s => s.GameId == gameId)
                            .Select(s => new GameLineup.Substitution(s.ReplacedPlayerId, s.SubstitutePlayerId, s.Name, s.UserId)),
                    ],
                    played);
            });
    }

    /// <summary>
    /// The Games one of these members plays, in their own Club, by <see cref="GameLineup.Plays"/>'s rule: recorded with
    /// its Score, or until then a regular nobody stands in for, or a Substitute.
    /// </summary>
    public static IQueryable<Game> PlayedBy(TennisDbContext db, IQueryable<ClubMembership> members) =>
        db.Games.Where(g => members.Any(m => m.ClubId == g.Stage.League.ClubId
            && (g.Score != null
                ? db.GamesPlayed.Any(p => p.GameId == g.Id && p.PlayerId == m.PlayerId)
                : db.GameSubstitutes.Any(s => s.GameId == g.Id && s.SubstitutePlayerId == m.PlayerId)
                    || (g.Sides.Any(s => s.Team.Members.Any(p => p.PlayerId == m.PlayerId))
                        && !db.GameSubstitutes.Any(s => s.GameId == g.Id && s.ReplacedPlayerId == m.PlayerId)))));

    /// <summary>
    /// Records who played the Game (<see cref="GamePlayed"/>), as its lineup has it now: in the transaction that
    /// gives it its Score, under the League's results lock, so it is what the Score was entered for.
    /// </summary>
    public static void Record(TennisDbContext db, Guid leagueId, Guid gameId, GameLineup lineup) =>
        db.GamesPlayed.AddRange(lineup.Plays.Select(e => new GamePlayed
        {
            LeagueId = leagueId,
            GameId = gameId,
            PlayerId = e.PlayerId,
            Side = e.Side,
            TeamId = e.TeamId,
            ReplacedPlayerId = e.SubForPlayerId,
        }));
}
