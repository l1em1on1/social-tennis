using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Stage's ladder as Players and Managers see it, and as its close counts
/// it: its Divisions from the top, each with its Teams, its Games
/// and their Scores, and its Standings; and what waits on the Manager. One
/// place, so the ladder and the close screen can't rank differently.
/// </summary>
public static class StageLadder
{
    /// <summary>
    /// One of a scored Game's regulars when it was played, from the record kept with its Score: a sub counts as the
    /// Player they stood in for.
    /// </summary>
    public sealed record RegularThen(Guid GameId, int Side, Guid PlayerId, string Name);

    /// <param name="open">Whether the Stage is still open, which each caller has read already.</param>
    /// <returns>
    /// The Divisions; what waits on the Manager; and each scored Game's regulars by id, which the ladder gives only by
    /// name, for Home to tell who played (<see cref="GetPlayerGames"/>).
    /// </returns>
    public static async Task<(IReadOnlyList<LadderDivision> Divisions, LadderAwaiting Awaiting, ILookup<Guid, RegularThen> RegularsThen)> BuildAsync(
        TennisDbContext db, Guid stageId, bool open, ScoreFormat format, LeagueType type, StandingsMode? mode, CancellationToken cancellationToken)
    {
        var places = await db.LadderPlaces
            .Where(p => p.StageId == stageId)
            .OrderBy(p => p.Position)
            .Select(p => new
            {
                p.Division,
                Withdrawn = p.Team.WithdrawnAt != null,
                Competitor = new LadderCompetitor(
                    p.TeamId,
                    p.Position,
                    p.Team.Members
                        .OrderBy(m => m.JoinedAt)
                        .ThenBy(m => m.PlayerId)
                        .Select(m => new LadderPlayer(m.PlayerId, m.Player.Name))
                        .ToList(),
                    p.Team.WithdrawnAt != null),
            })
            .AsSplitQuery()
            .ToListAsync(cancellationToken);
        var games = await db.Games
            .Where(g => g.StageId == stageId)
            .Select(g => new
            {
                g.Id,
                g.Division,
                // A Side is one Team, or in Foursomes two Players' Teams of one (ADR-0036).
                Sides = g.Sides.Select(s => new { s.Side, s.TeamId }).ToList(),
                Score = g.Score == null ? null : new { g.Score.Winner, g.Score.Retired, g.Score.Sets },
                NotPlayed = g.VoidedAt != null,
                g.Date,
                g.StartTime,
                g.Court,
            })
            .AsSplitQuery()
            .ToListAsync(cancellationToken);

        // Each scored Game's regulars, by Side: the record kept with its Score, not the Teams as they are now.
        var gameIds = games.Where(g => g.Score is not null).Select(g => g.Id).ToList();
        var regularsThen = (await db.GamesPlayed
                .Where(p => gameIds.Contains(p.GameId))
                .Select(p => new RegularThen(
                    p.GameId,
                    p.Side,
                    p.ReplacedPlayerId ?? p.PlayerId,
                    p.ReplacedPlayerId == null ? p.Player.Name : p.ReplacedPlayer!.Name))
                .ToListAsync(cancellationToken))
            .ToLookup(p => p.GameId);
        IReadOnlyList<IReadOnlyList<string>>? RegularsOf(Guid gameId)
        {
            IReadOnlyList<string> Side(int side) =>
                [.. regularsThen[gameId].Where(p => p.Side == side).OrderBy(p => p.Name).ThenBy(p => p.PlayerId).Select(p => p.Name)];
            return regularsThen.Contains(gameId) ? [Side(1), Side(2)] : null;
        }

        // Each Side's Teams top first; each Division's Games in ladder order: by Side 1's places, then Side 2's.
        var positionOf = places.ToDictionary(p => p.Competitor.TeamId, p => p.Competitor.Position);
        var sided = games
            .Select(g => new
            {
                g.Id,
                g.Division,
                First = (IReadOnlyList<Guid>)[.. g.Sides.Where(s => s.Side == 1).Select(s => s.TeamId).OrderBy(team => positionOf[team])],
                Second = (IReadOnlyList<Guid>)[.. g.Sides.Where(s => s.Side == 2).Select(s => s.TeamId).OrderBy(team => positionOf[team])],
                g.Score,
                g.NotPlayed,
                g.Date,
                g.StartTime,
                g.Court,
            })
            .ToList();
        // The Players' answers to Foursomes ties, each kept only while its tie stands as it was.
        // A closed Stage is as it closed: nothing more is said, and a mark no longer orders it.
        var leagueFormat = LeagueFormat.Of(type);
        var marks = leagueFormat.PlayersSettleTies && open
            ? await db.TieMarks
                .Where(m => m.StageId == stageId)
                .Select(m => new { m.Division, m.Place, m.Group, m.TeamId, MarkedBy = m.MarkedBy == null ? null : m.MarkedBy.Name, m.MarkedAt })
                .ToListAsync(cancellationToken)
            : [];
        var count = places.Select(p => p.Division).Distinct().Count();
        // Teams that have withdrawn: their Games not played don't count against their opponents.
        var withdrawn = places.Where(p => p.Withdrawn).Select(p => p.Competitor.TeamId).ToHashSet();
        var ranked = places
            .GroupBy(p => p.Division)
            .OrderBy(group => group.Key)
            .Select(group =>
            {
                var inDivision = sided
                    .Where(g => g.Division == group.Key)
                    .OrderBy(g => positionOf[g.First[0]])
                    // In Foursomes Side 1 always has the first place: 1+2, then 1+3, then 1+4.
                    .ThenBy(g => g.First.Count > 1 ? positionOf[g.First[1]] : 0)
                    .ThenBy(g => positionOf[g.Second[0]])
                    .ToList();
                var teams = (IReadOnlyList<Guid>)[.. group.Select(p => p.Competitor.TeamId)];
                var standings = leagueFormat.Rank(
                    teams,
                    [
                        .. inDivision.Select(g => new DivisionGame(
                            g.First,
                            g.Second,
                            g.Score is { } score ? Standings.ResultOf(format, score.Winner, score.Sets) : null,
                            g.NotPlayed)),
                    ],
                    mode ?? StandingsMode.Standard,
                    withdrawn);

                // A tie at a place that moves is the Players' to settle only once every Game is scored: one not
                // played leaves the Division to the Manager.
                var settledByPlayers = leagueFormat.PlayersSettleTies && open && inDivision.All(g => g.Score is not null);
                var playersTies = new List<LadderPlayersTie>();
                Guid? up = null, down = null;
                foreach (var place in settledByPlayers ? [TieMarkPlace.Up, TieMarkPlace.Down] : Array.Empty<TieMarkPlace>())
                {
                    if (Standings.TiedAt(standings, place, group.Key, count) is not { } tied)
                    {
                        continue;
                    }

                    var mark = marks.SingleOrDefault(m => m.Division == group.Key && m.Place == place && m.Group.ToHashSet().SetEquals(tied));
                    if (mark is not null && place == TieMarkPlace.Up)
                    {
                        up = mark.TeamId;
                    }
                    else if (mark is not null)
                    {
                        down = mark.TeamId;
                    }

                    playersTies.Add(new LadderPlayersTie(place, tied, mark is null ? null : new LadderTieMark(mark.TeamId, mark.MarkedBy, mark.MarkedAt)));
                }

                standings = Standings.OrderByMarks(standings, up, down);
                var division = new LadderDivision(
                    group.Key,
                    [.. group.Select(p => p.Competitor)],
                    [
                        .. inDivision.Select(g => new LadderGame(
                            g.Id,
                            g.First[0],
                            g.Second[0],
                            g.Score is { } score
                                ? new LadderGameScore(score.Winner, score.Retired, SetScore.Of(format, score.Sets))
                                : null,
                            g.NotPlayed,
                            g.First.Count > 1 ? g.First[1] : null,
                            g.Second.Count > 1 ? g.Second[1] : null,
                            g.Date,
                            g.StartTime,
                            g.Court,
                            RegularsOf(g.Id))),
                    ],
                    [
                        .. standings.Select(s => new LadderStanding(
                            s.TeamId, s.Rank, s.Played, s.Won, s.Lost, s.GamesFor, s.GamesAgainst, s.Tied,
                            Standings.MoveOf(s, standings, group.Key, count, up, down),
                            s.Points)),
                    ],
                    playersTies);
                return (Division: division, Ties: Standings.OpenTies(standings, group.Key, count, up, down).Select(tie => new LadderTie(group.Key, tie)));
            })
            .ToList();
        var divisions = ranked.Select(r => r.Division).ToList();

        // What waits on the Manager: Games nobody scored or voided, and ties that decide a move.
        // And doubles Teams whose partner leaves at the close, on its ladder and not withdrawn.
        var awaiting = new LadderAwaiting(
            [.. divisions.SelectMany(d => d.Games).Where(g => g.Score is null && !g.NotPlayed).Select(g => g.Id)],
            [.. ranked.SelectMany(r => r.Ties)],
            await PartnerSwaps.LeavingAtCloseAsync(db, stageId, cancellationToken));
        return (divisions, awaiting, regularsThen);
    }

    /// <summary>
    /// Places <paramref name="divisions"/> (Team ids, top first, each in
    /// ladder order) on <paramref name="stage"/>'s ladder, and makes each
    /// Division's Games (<see cref="LeagueFormat.GamesIn"/>). For Stage 1 at the
    /// start, and each Stage after a close.
    /// </summary>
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
