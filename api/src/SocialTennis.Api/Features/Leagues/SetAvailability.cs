using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Player picks the days they're free in their League's current Stage,
/// each with its time: the default for its weekday, any time, or its
/// own window. Every one of them, replacing what they picked before; a day
/// left out isn't free. A Stage held up past its deadline takes days
/// for the next week only, so its late Games are played soon
/// (<see cref="StageDates.LastDayToPick"/>).
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item>A Player the signed-in User doesn't hold, one not in the League's Club, one not in the League (nor standing in one of
/// its Games this Stage not yet played), or a League not started: 404.</item>
/// <item>The League has ended: 409 <c>stage-closed</c>.</item>
/// <item>A day outside the Stage: 400 under <c>days</c>.</item>
/// </list>
/// It holds the League's results lock, so two saves at once don't both write.
/// </remarks>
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
            var format = (DateOnly date) => date.ToString("d MMM yyyy", CultureInfo.InvariantCulture);
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["days"] = [$"Pick days in Stage {stage.Number}: from {format(stage.StartDate)} to {format(lastDay)}."],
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
