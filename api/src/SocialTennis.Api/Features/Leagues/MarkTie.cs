using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The Players decide, a coin toss or otherwise. It holds while the same Players are level there, and the Manager can
/// still order the tie at the close.
/// </summary>
public static class MarkTie
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid playerId,
        MarkTieRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!await LeaguePlayers.ActingAs(db, leagueId, playerId, user.UserId()).AnyAsync(cancellationToken))
        {
            return TypedResults.NotFound();
        }

        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        var stage = await db.Stages
            .Where(s => s.LeagueId == leagueId)
            .OrderByDescending(s => s.Number)
            .Select(s => new { s.Id, Closed = s.ClosedAt != null })
            .FirstOrDefaultAsync(cancellationToken);
        if (stage is null)
        {
            return NoTie();
        }

        if (stage.Closed)
        {
            return StageClose.AlreadyClosed();
        }

        if (await StageLadder.BuildAsync(db, stage.Id, clock.GetUtcNow(), cancellationToken) is not { } standings)
        {
            return TypedResults.NotFound();
        }

        var (divisions, _, _) = standings;
        var division = divisions.SingleOrDefault(d => d.Number == request.Division);
        if (division is null || !division.Competitors.Any(c => c.Players.Any(p => p.PlayerId == playerId)))
        {
            return Refusals.Forbidden(
                RefusalCode.NotInDivision,
                title: "Only the Division's own Players say who goes.",
                detail: "The Manager orders a tie when closing the Stage.");
        }

        if (division.PlayersTies.SingleOrDefault(t => t.Place == request.Place) is not { } tie)
        {
            return NoTie();
        }

        var other = division.PlayersTies.SingleOrDefault(t => t.Place != request.Place && t.TeamIds.ToHashSet().SetEquals(tie.TeamIds));
        if (!tie.TeamIds.Contains(request.TeamId) || other?.Mark?.TeamId == request.TeamId)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["teamId"] = [other?.Mark?.TeamId == request.TeamId
                    ? "They're already marked to go the other way."
                    : "Pick one of the Players level there."],
            });
        }

        var mark = await db.TieMarks.SingleOrDefaultAsync(
            m => m.StageId == stage.Id && m.Division == request.Division && m.Place == request.Place, cancellationToken);
        if (mark is null)
        {
            mark = new TieMark { StageId = stage.Id, LeagueId = leagueId, Division = request.Division, Place = request.Place };
            db.TieMarks.Add(mark);
        }

        mark.Group = [.. tie.TeamIds.Order()];
        mark.TeamId = request.TeamId;
        mark.MarkedById = playerId;
        mark.MarkedAt = clock.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    private static ProblemHttpResult NoTie() =>
        Refusals.Conflict(
            RefusalCode.NoTieToMark,
            title: "Nobody is level there for the Players to settle.",
            detail: "A tie is the Players' to mark once every Game in the Division has a score and none was not played. The ladder shows what's open.");
}
