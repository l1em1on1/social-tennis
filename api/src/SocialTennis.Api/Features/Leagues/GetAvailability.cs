using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The days a Player picked in their League's current Stage, each
/// with its time: its own, or the default for its weekday
/// (<see cref="Players.GetDefaultTimes"/>). Only their own: nobody else reads
/// a Player's days. A Game's other Players see only the times everyone in it
/// shares (<see cref="Games.GetGame"/>), which shows them where theirs overlap.
/// </summary>
/// <remarks>
/// A Player the signed-in User doesn't hold, one not in the League's Club, one not in the League (nor standing in one of its
/// Games this Stage), or a League with no open Stage (not started, or ended): 404.
/// </remarks>
public static class GetAvailability
{
    public static async Task<Results<Ok<GetAvailabilityResponse>, NotFound>> HandleAsync(
        Guid leagueId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (await Availability.OpenStageAsync(db, leagueId, playerId, user.UserId(), cancellationToken) is not { Closed: false } stage)
        {
            return TypedResults.NotFound();
        }

        // Up to the last day that can be picked: a day past it, picked when a held-up Stage still ran to the League's end
        // (before 2026-11-29), has no box to keep it by, so listing it would only have the next save drop it unseen.
        var lastDay = stage.LastDay(clock);
        var own = await db.AvailableDays.AsNoTracking()
            .Where(d => d.StageId == stage.Id && d.PlayerId == playerId && d.Date <= lastDay)
            .OrderBy(d => d.Date)
            .ToListAsync(cancellationToken);
        var defaults = await db.DefaultTimes.AsNoTracking().Where(t => t.PlayerId == playerId).ToListAsync(cancellationToken);
        var time = PlayerFreeTime.Of(own, defaults);
        var days = own
            .Select(day => (day, window: time.On(day.Date)!.Value))
            .Select(d => new AvailabilityDay(d.day.Date, d.day.Times, d.window.From, d.window.To))
            .ToList();

        return TypedResults.Ok(new GetAvailabilityResponse(
            new LeagueStageSummary(stage.Number, stage.StartDate, stage.EndDate), days, lastDay, ClubCalendar.Today(stage.TimeZone, clock)));
    }
}
