using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Manager moves a Team to another Division mid-Stage (see CONTEXT.md,
/// Division): the exceptional movement, say to rebalance after a Withdrawal,
/// by its own code path, not Relegation's. The Team starts at the
/// bottom of its new Division and plays everyone there still playing; its Games in the
/// Division it leaves are dropped, none of them having a result, and so is what Users were told of their Dates.
/// </summary>
/// <remarks>
/// <para>
/// A Team that already has a Score this Stage can't move (owner's to confirm,
/// 2026-11-22): every result stays where it was played, and the Teams left
/// behind are ranked alike, whether or not they had played it. It moves at
/// the close instead. Its Games marked not played count for nothing, and go.
/// </para>
/// <para>Refusals, in the order they're checked:</para>
/// <list type="bullet">
/// <item>Managers only, by the routing table's policy. No League, no Stage, or no such Team in it: 404.</item>
/// <item>The League has ended: 409 <c>stage-closed</c>.</item>
/// <item>A Foursomes League: 409 <c>foursomes-fixed</c>. Its Divisions are always 4, and a Player's
/// Games are a rotation of the four, so one Player can't move alone.</item>
/// <item>A withdrawn Team: 409 <c>team-withdrawn</c>. It stays whole and in its place until the close
/// (CONTEXT.md, Withdrawal), then leaves the ladder or is replaced.</item>
/// <item>A Team off the ladder: 409 <c>not-on-the-ladder</c>.</item>
/// <item>A Division the ladder hasn't got, or the one it's in: 400 under <c>toDivision</c>.</item>
/// <item>A Score this Stage: 409 <c>team-has-results</c>. Leaving a Division with two Teams still playing: 409
/// <c>division-too-small</c>, since a Division keeps at least two. A withdrawn Team doesn't count: it leaves at the close.</item>
/// </list>
/// It holds the League's entry and results locks, as closing does, so no Score
/// or close lands in the middle of it.
/// </remarks>
public static class MoveTeam
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        MoveTeamRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        var stage = await db.Stages
            .Where(s => s.LeagueId == leagueId)
            .OrderByDescending(s => s.Number)
            .Select(s => new { s.Id, Closed = s.ClosedAt != null })
            .FirstOrDefaultAsync(cancellationToken);
        var team = await db.Teams
            .Where(t => t.LeagueId == leagueId && t.Id == request.TeamId)
            .Select(t => new { Withdrawn = t.WithdrawnAt != null })
            .SingleOrDefaultAsync(cancellationToken);
        if (stage is null || team is null)
        {
            return TypedResults.NotFound();
        }

        if (stage.Closed)
        {
            return StageClose.AlreadyClosed();
        }

        var type = await db.Leagues.Where(l => l.Id == leagueId).Select(l => l.Type).SingleAsync(cancellationToken);
        if (LeagueFormat.Of(type).FixedDivisionSize is not null)
        {
            return Refusals.Conflict(
                RefusalCode.FoursomesFixed,
                title: "A Foursomes Player can't move Division mid-Stage.",
                detail: "A Foursomes Division is always 4 Players, who play their 3 Games together. Players move at the close.");
        }

        // Ahead of not-on-the-ladder: a withdrawn Team is on the ladder until the close and off it for good after, so
        // that refusal's "add it at the close" would be wrong for it.
        if (team.Withdrawn)
        {
            return LeagueLadder.TeamWithdrawn();
        }

        var places = await db.LadderPlaces
            .Where(p => p.StageId == stage.Id)
            .OrderBy(p => p.Position)
            .Select(p => new { p.TeamId, p.Division, Withdrawn = p.Team.WithdrawnAt != null })
            .ToListAsync(cancellationToken);
        if (places.SingleOrDefault(p => p.TeamId == request.TeamId) is not { } place)
        {
            return LeagueLadder.NotOnTheLadder();
        }

        var divisions = places.Max(p => p.Division);
        if (request.ToDivision > divisions || request.ToDivision == place.Division)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["toDivision"] = [request.ToDivision == place.Division
                    ? $"It's in Division {place.Division} already."
                    : $"This ladder has {divisions} Divisions."],
            });
        }

        if (await db.Games.AnyAsync(
                g => g.StageId == stage.Id && g.Score != null && g.Sides.Any(s => s.TeamId == request.TeamId), cancellationToken))
        {
            return LeagueLadder.HasResults();
        }

        // Only Teams still playing count toward the two a Division keeps: a withdrawn one leaves at the close, as the
        // close's own floor counts it. The Team moving hasn't withdrawn, so it's one of them.
        if (places.Count(p => p.Division == place.Division && !p.Withdrawn) <= League.MinDivisionSize)
        {
            return LeagueLadder.DivisionTooSmall(place.Division);
        }

        // Its Games in the Division it leaves: none has a Score, so no result or history goes with them.
        var dropped = await db.Games
            .Where(g => g.StageId == stage.Id && g.Score == null && g.Sides.Any(s => s.TeamId == request.TeamId))
            .Select(g => g.Id)
            .ToListAsync(cancellationToken);
        await db.Games.Where(g => dropped.Contains(g.Id)).ExecuteDeleteAsync(cancellationToken);
        await NotificationInbox.WithdrawAsync(db, [.. dropped.Select(GameDateAgreed.AboutOf)], cancellationToken);

        // The ladder again, the Team last in its new Division, and every place renumbered: a Division is a run of
        // consecutive places, and a place's key is its position.
        // A withdrawn Team keeps its place, but gets no new Game: nobody could play it, and it would hold up the close.
        var opponents = places.Where(p => p.Division == request.ToDivision && !p.Withdrawn).Select(p => p.TeamId).ToList();
        var order = places
            .Where(p => p.TeamId != request.TeamId)
            .Select(p => (p.TeamId, p.Division))
            .ToList();
        order.Insert(order.FindLastIndex(p => p.Division == request.ToDivision) + 1, (request.TeamId, request.ToDivision));
        await db.LadderPlaces.Where(p => p.StageId == stage.Id).ExecuteDeleteAsync(cancellationToken);
        for (var index = 0; index < order.Count; index++)
        {
            db.LadderPlaces.Add(new LadderPlace
            {
                StageId = stage.Id,
                LeagueId = leagueId,
                Position = index + 1,
                Division = order[index].Division,
                TeamId = order[index].TeamId,
            });
        }

        // It plays each of them once; they're higher, so each is Side 1.
        foreach (var opponent in opponents)
        {
            var game = new Game { Id = Guid.NewGuid(), LeagueId = leagueId, StageId = stage.Id, Division = request.ToDivision };
            game.Sides.Add(new GameSide { LeagueId = leagueId, Side = 1, TeamId = opponent });
            game.Sides.Add(new GameSide { LeagueId = leagueId, Side = 2, TeamId = request.TeamId });
            db.Games.Add(game);
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
