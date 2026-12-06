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
/// A League Game for its Match screen (#38): both Sides with who plays them
/// and who stands in for whom (#11), its Score once entered with every change
/// to it, which of the signed-in User's Players play in it or are on its Teams, and what
/// the User may do with it, as <see cref="GameRules"/> answers each write (#289). Seen by
/// whoever can see its League's ladder (#7), the League's Players and Managers, and
/// by whoever plays it (<see cref="GameAccess"/>): a Substitute from outside the
/// League sees this Game alone (#11).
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
        var userId = user.UserId();
        var game = await db.Games
            .Where(g => g.Id == gameId)
            .Select(g => new
            {
                g.Id,
                g.LeagueId,
                LeagueName = g.Stage.League.Name,
                ClubName = g.Stage.League.Club.Name,
                g.Stage.League.Club.TimeZone,
                g.Stage.League.Type,
                g.Stage.League.ScoreFormat,
                g.Stage.League.SubstitutesAllowed,
                Stage = new GameStage(g.Stage.Number, g.Stage.StartDate, g.Stage.EndDate, g.Stage.ClosedAt != null),
                LeagueEndDate = g.Stage.League.EndDate,
                g.Division,
                NotPlayed = g.VoidedAt != null,
                g.StageId,
                g.Date,
                g.StartTime,
                g.Court,
                DateSetBy = g.DateSetBy == null ? null : g.DateSetBy.Name,
                // A Side is one Team, or in Foursomes two Players' Teams of one (ADR-0036), grouped below.
                Sides = g.Sides
                    .Select(s => new
                    {
                        s.Side,
                        s.TeamId,
                        Place = db.LadderPlaces.Where(p => p.StageId == g.StageId && p.TeamId == s.TeamId).Select(p => p.Position).FirstOrDefault(),
                        Withdrawn = s.Team.WithdrawnAt != null,
                    })
                    .ToList(),
                Score = g.Score == null
                    ? null
                    : new
                    {
                        g.Score.PlayedOn,
                        g.Score.Sets,
                        g.Score.Winner,
                        g.Score.Retired,
                        SubmittedBy = g.Score.SubmittedBy != null
                            ? g.Score.SubmittedBy.Name
                            // A deleted Manager (#116) leaves no User: "A manager", never a Former player matched null to null.
                            : g.Score.SubmittedByUserId == null
                                ? null
                                : db.Players.Where(p => p.UserId == g.Score.SubmittedByUserId).OrderBy(p => p.CreatedAt).ThenBy(p => p.Id).Select(p => p.Name).FirstOrDefault(),
                        RecordedByManager = g.Score.SubmittedById == null,
                        g.Score.SubmittedAt,
                        g.Score.Version,
                    },
            })
            .AsSplitQuery()
            .SingleOrDefaultAsync(cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        // Who plays (#11): each Side's Players, the ones the signed-in User holds, and whose free days make the shared ones.
        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        if (!await GameAccess.SeesAsync(db, access, user, game.LeagueId, lineup, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var manages = await access.RunsLeagueAsync(user, game.LeagueId, cancellationToken);
        var needed = lineup.Plays.DistinctBy(e => e.PlayerId).ToList();
        var yours = lineup.Plays.Where(e => e.UserId == userId).Select(e => e.PlayerId).ToList();
        var yourRegulars = lineup.Regulars.Where(e => e.UserId == userId).Select(e => e.PlayerId).ToList();
        var managers = await LeagueManagerList.NamesAsync(db, game.LeagueId, cancellationToken);
        var today = ClubCalendar.Today(game.TimeZone, clock);

        // The days that suit everyone (#9, #276), for the Game's own Players while there's still a Stage to play it in:
        // from today, or the Stage's start if later, to the last day its Players can set (Availability.CurrentStage).
        GameAvailability? availability = null;
        if (yours.Count > 0 && !game.Stage.Closed)
        {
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
            availability = new GameAvailability(
                [.. FreeTime.Shared(times.Values, first, last).Select(day => new SharedTime(day.Date, day.Window.From, day.Window.To))],
                [.. needed.Where(p => !times[p.PlayerId].Given).Select(p => p.Name)]);
        }
        var score = game.Score is { } s
            ? new GameScore(s.PlayedOn, SetScore.Of(game.ScoreFormat, s.Sets), s.Winner, s.Retired, s.SubmittedBy, s.RecordedByManager, s.SubmittedAt, s.Version)
            : null;
        var changes = await db.ScoreChanges
            .Where(c => c.LeagueId == game.LeagueId && c.GameId == gameId)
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
        var history = changes
            .Select(c => new ScoreHistoryEntry(c.Kind, c.By, c.At, c.Before is { } before ? snapshot(before) : null, snapshot(c.After)))
            .ToList();

        // What the User may do with it (#289): the rule each write asks, about the state GameScores.LockAsync reads,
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
            [
                .. game.Sides
                    .GroupBy(s => s.Side)
                    .OrderBy(side => side.Key)
                    .Select(side => side.OrderBy(s => s.Place).ThenBy(s => s.TeamId).ToList())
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
            ],
            [.. lineup.Substitutes.Select(e => new GameSubstituteSummary(e.Side, e.SubForPlayerId!.Value, e.SubFor!, e.PlayerId, e.Name))],
            score,
            game.NotPlayed,
            history,
            yours,
            yourRegulars,
            manages,
            operations,
            game.SubstitutesAllowed,
            // As Substitutions decides who and when, for the screens to offer it: a regular names only for their own Side,
            // and only while someone on it hasn't withdrawn; a Manager names for either Side.
            (lineup.Regulars.Any(e => e.UserId == userId && lineup.CanNameOnSideOf(e.PlayerId)) || (manages && lineup.AnyoneToNameFor))
                && game.SubstitutesAllowed && game.Score is null && !game.NotPlayed && !game.Stage.Closed,
            managers,
            game.TimeZone,
            today,
            game.Date,
            game.StartTime,
            game.Court,
            game.DateSetBy,
            availability));
    }
}
