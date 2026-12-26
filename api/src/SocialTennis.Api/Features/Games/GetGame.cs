using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.Features.Games;

/// <summary>Anyone who can't see it gets a 404, as if it weren't there (ADR-0017).</summary>
public static class GetGame
{
    public static async Task<Results<Ok<GetGameResponse>, NotFound>> HandleAsync(
        Guid gameId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var game = await ReadAsync(db, gameId, cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        var viewer = await GameAccess.ViewerAsync(db, access, user, game.LeagueId, lineup, cancellationToken);
        if (!viewer.Sees)
        {
            return TypedResults.NotFound();
        }

        var managers = await LeagueManagerList.NamesAsync(db, game.LeagueId, cancellationToken);
        var history = await HistoryAsync(db, game, cancellationToken);

        // One who left the Club plays on, but isn't theirs to act as here.
        var manages = viewer.RunsLeague;
        var yours = lineup.Plays.Where(e => viewer.Counted.Contains(e.PlayerId)).Select(e => e.PlayerId).ToList();
        var yourRegulars = lineup.Regulars.Where(e => viewer.Counted.Contains(e.PlayerId)).Select(e => e.PlayerId).ToList();
        var today = ClubCalendar.Today(game.TimeZone, clock);
        var availability = yours.Count > 0 && !game.Stage.Closed
            ? await SharedDaysAsync(db, game, lineup, today, clock, cancellationToken)
            : null;
        var now = clock.GetUtcNow();
        var turns = TurnsOf(game, lineup, yours, now);
        var score = game.Score is { } s
            ? new GameScore(s.PlayedOn, SetScore.Of(game.ScoreFormat, s.Sets), s.Winner, s.Retired, s.SubmittedBy, s.RecordedByManager, s.SubmittedAt, s.Version,
                ConfirmationOf(game, s, turns, now))
            : null;

        // What the User may do with it: the rule each write asks, about the state LockedGame.LockAsync reads,
        // from the same columns. Read without the results lock, as a read: a write that races it answers for itself.
        var operations = GameOperations.Of(
            new GameState(
                Scored: game.Score is not null,
                NotPlayed: game.NotPlayed,
                StageClosed: game.Stage.Closed,
                SideWithdrawn: game.Sides.Any(s => s.Withdrawn)),
            new GameCaller(
                PlaysInIt: yours.Count > 0,
                RunsLeague: manages,
                MustAnswer: yours.Count > 0 && turns.Count(t => t.Turn is ScoreTurn.Answer or ScoreTurn.Reconsider) == yours.Count));
        return TypedResults.Ok(new GetGameResponse(
            game.Id,
            game.LeagueId,
            game.LeagueName,
            game.ClubName,
            game.Type,
            game.ScoreFormat,
            game.Stage,
            game.Division,
            SidesOf(game, lineup),
            [.. lineup.Substitutes.Select(e => new GameSubstituteSummary(e.Side, e.SubForPlayerId!.Value, e.SubFor!, e.PlayerId, e.Name))],
            score,
            game.NotPlayed,
            history,
            yours,
            yourRegulars,
            manages,
            operations,
            game.SubstitutesAllowed,
            MayNameSubstitute(game, lineup, yourRegulars, manages),
            managers,
            game.TimeZone,
            today,
            game.Date,
            game.StartTime,
            game.Court,
            game.DateSetBy,
            availability));
    }

    private static Task<GameRow?> ReadAsync(TennisDbContext db, Guid gameId, CancellationToken cancellationToken) =>
        db.Games
            .Where(g => g.Id == gameId)
            .Select(g => new GameRow
            {
                Id = g.Id,
                LeagueId = g.LeagueId,
                LeagueName = g.Stage.League.Name,
                ClubName = g.Stage.League.Club.Name,
                TimeZone = g.Stage.League.Club.TimeZone,
                Type = g.Stage.League.Type,
                ScoreFormat = g.Stage.League.ScoreFormat,
                SubstitutesAllowed = g.Stage.League.SubstitutesAllowed,
                Stage = new GameStage(g.Stage.Number, g.Stage.StartDate, g.Stage.EndDate, g.Stage.ClosedAt != null),
                LeagueEndDate = g.Stage.League.EndDate,
                Division = g.Division,
                NotPlayed = g.VoidedAt != null,
                StageId = g.StageId,
                Date = g.Date,
                StartTime = g.StartTime,
                Court = g.Court,
                DateSetBy = g.DateSetBy == null ? null : g.DateSetBy.Name,
                // A Side is one Team, or in Foursomes two Players' Teams of one, grouped by SidesOf, which keeps
                // this order.
                Sides = g.Sides
                    .Select(s => new SideRow
                    {
                        Side = s.Side,
                        TeamId = s.TeamId,
                        Place = db.LadderPlaces.Where(p => p.StageId == g.StageId && p.TeamId == s.TeamId).Select(p => p.Position).FirstOrDefault(),
                        Withdrawn = s.Team.WithdrawnAt != null,
                    })
                    .OrderBy(s => s.Side)
                    .ThenBy(s => s.Place)
                    .ThenBy(s => s.TeamId)
                    .ToList(),
                Score = g.Score == null
                    ? null
                    : new ScoreRow
                    {
                        PlayedOn = g.Score.PlayedOn,
                        Sets = g.Score.Sets,
                        Winner = g.Score.Winner,
                        Retired = g.Score.Retired,
                        SubmittedBy = g.Score.SubmittedBy != null
                            ? g.Score.SubmittedBy.Name
                            // A deleted Manager leaves no User: "A manager", never a Former player matched null to null.
                            : g.Score.SubmittedByUserId == null
                                ? null
                                : db.Players.Where(p => p.UserId == g.Score.SubmittedByUserId).OrderBy(p => p.CreatedAt).ThenBy(p => p.Id).Select(p => p.Name).FirstOrDefault(),
                        RecordedByManager = g.Score.SubmittedById == null,
                        SubmittedAt = g.Score.SubmittedAt,
                        Version = g.Score.Version,
                        Confirmation = g.Score.Confirmation,
                        AnsweredBy = g.Score.Confirmation!.AnsweredBy!.Name,
                    },
            })
            .SingleOrDefaultAsync(cancellationToken);

    private static async Task<GameAvailability> SharedDaysAsync(
        TennisDbContext db,
        GameRow game,
        GameLineup lineup,
        DateOnly today,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var needed = lineup.Plays.DistinctBy(e => e.PlayerId).ToList();
        var neededIds = needed.Select(p => p.PlayerId).ToList();
        var own = await db.AvailableDays.AsNoTracking()
            .Where(d => d.StageId == game.StageId && neededIds.Contains(d.PlayerId))
            .ToListAsync(cancellationToken);
        var defaults = await db.DefaultTimes.AsNoTracking().Where(t => neededIds.Contains(t.PlayerId)).ToListAsync(cancellationToken);
        var times = needed.ToDictionary(
            p => p.PlayerId,
            p => PlayerFreeTime.Of(own.Where(d => d.PlayerId == p.PlayerId), defaults.Where(t => t.PlayerId == p.PlayerId)));
        var first = today > game.Stage.StartDate ? today : game.Stage.StartDate;
        var last = StageDates.LastDayToPick(game.Stage.EndDate, game.LeagueEndDate, game.TimeZone, clock);
        return new GameAvailability(
            [.. FreeTime.Shared(times.Values, first, last).Select(day => new SharedTime(day.Date, day.Window.From, day.Window.To))],
            [.. needed.Where(p => !times[p.PlayerId].Given).Select(p => p.Name)]);
    }

    private static async Task<List<ScoreHistoryEntry>> HistoryAsync(TennisDbContext db, GameRow game, CancellationToken cancellationToken)
    {
        var changes = await db.ScoreChanges
            .Where(c => c.LeagueId == game.LeagueId && c.GameId == game.Id)
            .OrderByDescending(c => c.At)
            .ThenByDescending(c => c.Kind)
            .Select(c => new
            {
                c.Kind,
                By = c.ByPlayer != null
                    ? c.ByPlayer.Name
                    : c.ByUserId == null
                        ? null
                        : db.Players.Where(p => p.UserId == c.ByUserId).OrderBy(p => p.CreatedAt).ThenBy(p => p.Id).Select(p => p.Name).FirstOrDefault(),
                c.At,
                c.Before,
                c.After,
            })
            .ToListAsync(cancellationToken);
        return [.. changes.Select(c => new ScoreHistoryEntry(c.Kind, c.By, c.At, c.Before is { } before ? SnapshotOf(game, before) : null, SnapshotOf(game, c.After)))];
    }

    private static List<PlayerScoreTurn> TurnsOf(GameRow game, GameLineup lineup, IEnumerable<Guid> yours, DateTimeOffset now) =>
    [
        .. yours
            .Select(id => (Id: id, Turn: game.Score?.Confirmation?.TurnOf(lineup.SideOf(id)!.Value, now, game.Stage.Closed)))
            .Where(yours => yours.Turn is not null)
            .Select(yours => new PlayerScoreTurn(yours.Id, yours.Turn!.Value)),
    ];

    private static GameScoreConfirmation? ConfirmationOf(
        GameRow game, ScoreRow score, IReadOnlyList<PlayerScoreTurn> turns, DateTimeOffset now) =>
        score.Confirmation is { } asked && asked.StatusAt(now, game.Stage.Closed) is { } status
            ? new GameScoreConfirmation(
                status,
                asked.AskedSide,
                asked.AnswerBy,
                score.AnsweredBy,
                asked.Proposed is { } proposed ? SnapshotOf(game, proposed) : null,
                asked.Note,
                turns,
                asked.Version)
            : null;

    private static ScoreSnapshot SnapshotOf(GameRow game, ScoreValue value) =>
        new(value.PlayedOn, SetScore.Of(game.ScoreFormat, value.Sets), value.Winner, value.Retired);

    /// <summary>Grouping keeps the order read, of the Sides and of the Teams in each.</summary>
    private static List<GameSideSummary> SidesOf(GameRow game, GameLineup lineup) =>
    [
        .. game.Sides
            .GroupBy(s => s.Side)
            .Select(side => side.ToList())
            .Select(teams => new GameSideSummary(
                teams[0].Side,
                teams[0].TeamId,
                [
                    .. teams.SelectMany(t => lineup.Plays
                        .Where(e => e.TeamId == t.TeamId)
                        .Select(e => new GamePlayer(e.PlayerId, e.Name, e.Withdrawn, e.SubForPlayerId, e.SubFor))),
                ],
                teams.Count > 1 ? teams[1].TeamId : null,
                teams.Any(t => t.Withdrawn))),
    ];

    /// <summary>By the rule of <see cref="Substitutions"/>, for the screens to offer it.</summary>
    private static bool MayNameSubstitute(GameRow game, GameLineup lineup, List<Guid> yourRegulars, bool manages) =>
        (yourRegulars.Any(lineup.CanNameOnSideOf) || (manages && lineup.AnyoneToNameFor))
        && game.SubstitutesAllowed && game.Score is null && !game.NotPlayed && !game.Stage.Closed;

    private sealed class GameRow
    {
        public required Guid Id { get; init; }
        public required Guid LeagueId { get; init; }
        public required string LeagueName { get; init; }
        public required string ClubName { get; init; }
        public required string TimeZone { get; init; }
        public required LeagueType Type { get; init; }
        public required ScoreFormat ScoreFormat { get; init; }
        public required bool SubstitutesAllowed { get; init; }
        public required GameStage Stage { get; init; }
        public required DateOnly LeagueEndDate { get; init; }
        public required int Division { get; init; }
        public required bool NotPlayed { get; init; }
        public required Guid StageId { get; init; }
        public required DateOnly? Date { get; init; }
        public required TimeOnly? StartTime { get; init; }
        public required string? Court { get; init; }
        public required string? DateSetBy { get; init; }
        public required List<SideRow> Sides { get; init; }
        public required ScoreRow? Score { get; init; }
    }

    private sealed class SideRow
    {
        public required int Side { get; init; }
        public required Guid TeamId { get; init; }
        public required int Place { get; init; }
        public required bool Withdrawn { get; init; }
    }

    private sealed class ScoreRow
    {
        public required DateOnly PlayedOn { get; init; }
        public required List<ScoreSet> Sets { get; init; }
        public required int Winner { get; init; }
        public required bool Retired { get; init; }
        public required string? SubmittedBy { get; init; }
        public required bool RecordedByManager { get; init; }
        public required DateTimeOffset SubmittedAt { get; init; }
        public required uint Version { get; init; }
        public required ScoreConfirmation? Confirmation { get; init; }
        public required string? AnsweredBy { get; init; }
    }
}
