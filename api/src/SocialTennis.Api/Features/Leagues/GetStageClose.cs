using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

public static class GetStageClose
{
    public static async Task<Results<Ok<GetStageCloseResponse>, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var league = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => new
            {
                l.Type,
                l.EndDate,
                l.StageLength,
                l.Club.TimeZone,
                Stage = l.Stages.OrderByDescending(s => s.Number).Select(s => new { s.Id, s.Number, s.StartDate, s.EndDate, Closed = s.ClosedAt != null }).FirstOrDefault(),
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (league?.Stage is not { } stage)
        {
            return TypedResults.NotFound();
        }

        if (stage.Closed)
        {
            return StageClose.AlreadyClosed();
        }

        if (await StageLadder.BuildAsync(db, stage.Id, clock.GetUtcNow(), cancellationToken) is not { } standings)
        {
            return TypedResults.NotFound();
        }

        var (divisions, awaiting, _) = standings;
        var next = StageDates.Next(stage.EndDate, league.EndDate, league.StageLength);
        var offLadder = next is null ? [] : await StageClose.OffLadderAsync(db, leagueId, stage.Id, league.Type, cancellationToken);

        return TypedResults.Ok(new GetStageCloseResponse(
            new LeagueStageSummary(stage.Number, stage.StartDate, stage.EndDate),
            league.EndDate,
            StageDates.DeadlinePassed(stage.EndDate, league.TimeZone, clock),
            divisions,
            awaiting,
            StageClose.Waiting(league.Type, offLadder),
            next is { } dates ? new CloseNextStage(dates.Start, dates.End) : null,
            offLadder));
    }
}
