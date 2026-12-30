using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using static SocialTennis.Api.Features.Leagues.LadderCalculation;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>One read, so the ladder and the close screen can't differ. <see cref="LadderCalculation"/> works it out.</summary>
public static class StageLadder
{
    /// <summary>A sub counts as the Player they stood in for.</summary>
    public sealed record RegularThen(Guid GameId, int Side, Guid PlayerId, string Name);

    public sealed record Ladder(IReadOnlyList<LadderDivision> Divisions, LadderAwaiting Awaiting, ILookup<Guid, RegularThen> RegularsThen);

    public static async Task<Ladder?> BuildAsync(TennisDbContext db, Guid stageId, DateTimeOffset now, CancellationToken cancellationToken) =>
        (await BuildAsync(db, [stageId], now, cancellationToken)).GetValueOrDefault(stageId);

    /// <summary>As many queries for several as for one.</summary>
    public static async Task<IReadOnlyDictionary<Guid, Ladder>> BuildAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> stageIds, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var stages = await ReadStagesAsync(db, stageIds, cancellationToken);
        var games = await ReadGamesAsync(db, stageIds, cancellationToken);
        var regularsThen = await RegularsThenAsync(db, games.SelectMany(stageGames => stageGames), cancellationToken);
        var settling = stages.Where(s => s.PlayersSettleTies).Select(s => s.Id).ToList();
        var marks = settling.Count > 0 ? await TieMarksAsync(db, settling, cancellationToken) : null;
        var leaving = await PartnerSwaps.LeavingAtCloseAsync(db, stageIds, cancellationToken);
        return stages.ToDictionary(
            s => s.Id,
            s => LadderCalculation.Of(s, [.. games[s.Id]], [.. marks?[s.Id] ?? []], regularsThen, [.. leaving[s.Id]], now));
    }

    /// <summary>
    /// One query, where the places' Players are a collection within a collection: joined at different levels, they make
    /// no cartesian explosion (EF Core docs, "Single vs. split queries"). Said explicitly, so EF Core doesn't warn that
    /// it might.
    /// </summary>
    private static async Task<List<PlacedStage>> ReadStagesAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> stageIds, CancellationToken cancellationToken) =>
        await db.Stages
            .Where(s => stageIds.Contains(s.Id))
            .Select(s => new PlacedStage(
                s.Id,
                s.League.Type,
                s.League.ScoreFormat,
                s.League.StandingsMode,
                s.ClosedAt == null,
                s.Places
                    .OrderBy(p => p.Position)
                    .Select(p => new PlacedTeam(
                        p.Division,
                        new LadderCompetitor(
                            p.TeamId,
                            p.Position,
                            p.Team.Members
                                .OrderBy(m => m.JoinedAt)
                                .ThenBy(m => m.PlayerId)
                                .Select(m => new LadderPlayer(m.PlayerId, m.Player.Name))
                                .ToList(),
                            p.Team.WithdrawnAt != null)))
                    .ToList()))
            .AsSingleQuery()
            .ToListAsync(cancellationToken);

    private static async Task<ILookup<Guid, PlacedGame>> ReadGamesAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> stageIds, CancellationToken cancellationToken) =>
        (await db.Games
            // A Score's Sets come with the Score tracked, and a tracked one isn't read again: a close would count what it
            // was before the lock.
            .AsNoTracking()
            .Where(g => stageIds.Contains(g.StageId))
            .Select(g => new
            {
                g.StageId,
                Game = new PlacedGame(
                    g.Id,
                    g.Division,
                    g.Sides.Select(s => new SideTeam(s.Side, s.TeamId)).ToList(),
                    g.Score == null ? null : new EnteredScore(g.Score.Winner, g.Score.Retired, g.Score.Sets, g.Score.Confirmation),
                    g.VoidedAt != null,
                    g.Date,
                    g.StartTime,
                    g.Court),
            })
            .ToListAsync(cancellationToken))
        .ToLookup(g => g.StageId, g => g.Game);

    /// <summary>
    /// The record kept with the Score, not the Teams as they are now. By name in the database's collation, then by id,
    /// as the ladder and Home name them.
    /// </summary>
    private static async Task<ILookup<Guid, RegularThen>> RegularsThenAsync(
        TennisDbContext db, IEnumerable<PlacedGame> games, CancellationToken cancellationToken)
    {
        var scored = games.Where(g => g.Score is not null).Select(g => g.Id).ToList();
        return (await db.GamesPlayed
                .Where(p => scored.Contains(p.GameId))
                .Select(p => new
                {
                    p.GameId,
                    p.Side,
                    PlayerId = p.ReplacedPlayerId ?? p.PlayerId,
                    Name = p.ReplacedPlayerId == null ? p.Player.Name : p.ReplacedPlayer!.Name,
                })
                .OrderBy(p => p.Name)
                .ThenBy(p => p.PlayerId)
                .Select(p => new RegularThen(p.GameId, p.Side, p.PlayerId, p.Name))
                .ToListAsync(cancellationToken))
            .ToLookup(p => p.GameId);
    }

    private static async Task<ILookup<Guid, PlayersMark>> TieMarksAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> stageIds, CancellationToken cancellationToken) =>
        (await db.TieMarks
            .Where(m => stageIds.Contains(m.StageId))
            .Select(m => new
            {
                m.StageId,
                Mark = new PlayersMark(m.Division, m.Place, m.Group, m.TeamId, m.MarkedBy == null ? null : m.MarkedBy.Name, m.MarkedAt),
            })
            .ToListAsync(cancellationToken))
        .ToLookup(m => m.StageId, m => m.Mark);

    /// <summary>The Divisions are Team ids, top first.</summary>
    public static void Place(Stage stage, Guid leagueId, LeagueType type, IReadOnlyList<IReadOnlyList<Guid>> divisions)
    {
        var position = 0;
        for (var division = 1; division <= divisions.Count; division++)
        {
            var members = divisions[division - 1];
            foreach (var teamId in members)
            {
                stage.Places.Add(new LadderPlace { LeagueId = leagueId, Position = ++position, Division = division, TeamId = teamId });
            }

            foreach (var (first, second) in LeagueFormat.Of(type).GamesIn(members.Count))
            {
                var game = new Game { Id = Guid.NewGuid(), LeagueId = leagueId, Division = division };
                foreach (var (side, places) in new[] { (1, first), (2, second) })
                {
                    foreach (var place in places)
                    {
                        game.Sides.Add(new GameSide { LeagueId = leagueId, Side = side, TeamId = members[place] });
                    }
                }

                stage.Games.Add(game);
            }
        }
    }
}
