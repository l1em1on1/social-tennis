using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Replaces what they picked before. A Stage held up past its deadline takes days for the next week only, so its late
/// Games are played soon. Under the League's results lock, so two saves at once don't both write.
/// </summary>
public static class SetAvailability
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid playerId,
        SetAvailabilityRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueResultsLock.BeginAsync(db, leagueId, cancellationToken);
        if (await Availability.OpenStageAsync(db, leagueId, playerId, user.UserId(), cancellationToken) is not { } stage)
        {
            return TypedResults.NotFound();
        }

        if (stage.Closed)
        {
            return StageClose.AlreadyClosed();
        }

        var lastDay = stage.LastDay(clock);
        if (request.Days.Any(day => day.Date < stage.StartDate || day.Date > lastDay))
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["days"] = [$"Pick days in Stage {stage.Number}: from {MessageDate.Of(stage.StartDate)} to {MessageDate.Of(lastDay)}."],
            });
        }

        await db.AvailableDays.Where(d => d.StageId == stage.Id && d.PlayerId == playerId).ExecuteDeleteAsync(cancellationToken);
        db.AvailableDays.AddRange(request.Days.Select(day => new AvailableDay
        {
            StageId = stage.Id,
            PlayerId = playerId,
            Date = day.Date,
            AnyTime = day.Times == DayTimes.AnyTime,
            From = day.Times == DayTimes.Window ? day.From : null,
            To = day.Times == DayTimes.Window ? day.To : null,
        }));
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
