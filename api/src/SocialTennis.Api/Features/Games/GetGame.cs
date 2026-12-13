using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A League Game for its Match screen: both Sides with who plays them
/// and who stands in for whom, its Score once entered with every change
/// to it, which of the signed-in User's Players play in it or are on its Teams, and what
/// the User may do with it, as <see cref="GameRules"/> answers each write. Seen by
/// whoever can see its League's ladder, the League's Players in its Club and its Managers, and
/// by whoever in the Club plays it (<see cref="GameAccess"/>): a Substitute from outside the
/// League sees this Game alone.
/// </summary>
/// <remarks>Anyone else gets a 404, as if the Game weren't there (ADR-0017).</remarks>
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

        // Who plays: each Side's Players, the ones the signed-in User holds, and whose free days make the shared ones.
        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        var viewer = await GameAccess.ViewerAsync(db, access, user, game.LeagueId, lineup, cancellationToken);
        if (!viewer.Sees)
        {
            return TypedResults.NotFound();
        }

        var managers = await LeagueManagerList.NamesAsync(db, game.LeagueId, cancellationToken);
        var history = await HistoryAsync(db, game, cancellationToken);

        // Only the User's Players who count for it: one who left the Club plays on, but isn't theirs to act as here.
        var manages = viewer.RunsLeague;
        var yours = lineup.Plays.Where(e => viewer.Counted.Contains(e.PlayerId)).Select(e => e.PlayerId).ToList();
        var yourRegulars = lineup.Regulars.Where(e => viewer.Counted.Contains(e.PlayerId)).Select(e => e.PlayerId).ToList();
        var today = ClubCalendar.Today(game.TimeZone, clock);
        // The last read, as only the Game's own Players need it, while there's still a Stage to play it in.
        var availability = yours.Count > 0 && !game.Stage.Closed
            ? await SharedDaysAsync(db, game, lineup, today, clock, cancellationToken)
            : null;
        var score = game.Score is { } s
            ? new GameScore(s.PlayedOn, SetScore.Of(game.ScoreFormat, s.Sets), s.Winner, s.Retired, s.SubmittedBy, s.RecordedByManager, s.SubmittedAt, s.Version)
            : null;

        // What the User may do with it: the rule each write asks, about the state GameScores.LockAsync reads,
        // from the same columns. Read without the results lock, as a read: a write that races it answers for itself.
        var operations = GameOperations.Of(
            new GameState(
                Scored: game.Score is not null,
                NotPlayed: game.NotPlayed,
                StageClosed: game.Stage.Closed,
                SideWithdrawn: game.Sides.Any(s => s.Withdrawn)),
            new GameCaller(PlaysInIt: yours.Count > 0, RunsLeague: manages));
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

    /// <summary>The Game with its League's, Stage's and Club's facts, its Sides and its Score; null if there's none.</summary>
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
                // A Side is one Team, or in Foursomes two Players' Teams of one (ADR-0036), grouped by SidesOf:
                // Side 1 first, and on a Side the higher on the ladder first.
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
                    },
            })
            .SingleOrDefaultAsync(cancellationToken);

    /// <summary>
    /// The days that suit everyone who plays it, from today, or the Stage's start if later, to the last day its Players
    /// can set (Availability.CurrentStage), and who of them hasn't said when they're free.
    /// </summary>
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

    /// <summary>Every change to its Score, the latest first, with who made it.</summary>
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
        var snapshot = (ScoreValue value) => new ScoreSnapshot(value.PlayedOn, SetScore.Of(game.ScoreFormat, value.Sets), value.Winner, value.Retired);
        return [.. changes.Select(c => new ScoreHistoryEntry(c.Kind, c.By, c.At, c.Before is { } before ? snapshot(before) : null, snapshot(c.After)))];
    }

    /// <summary>
    /// Its two Sides, each with its Team or, in Foursomes, its two, in the order read: grouping keeps the order of the
    /// groups and of the Teams in each.
    /// </summary>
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

    /// <summary>
    /// Whether the User may name a Substitute now, as <see cref="Substitutions"/> decides who and when, for the screens
    /// to offer it: a regular names only for their own Side, and only while someone on it hasn't withdrawn; a Manager
    /// names for either Side.
    /// </summary>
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
    }
}
