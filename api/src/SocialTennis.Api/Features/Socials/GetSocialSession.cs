using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// One week of a Social, as <see cref="SocialWeekView"/> reads it, with the courts the Club's other Socials have then
/// for those who run it (<see cref="CourtClashes"/>). A date that isn't one of its weeks (another weekday, before its
/// first, more than four weeks ahead, or after it ended) is a 404.
/// </summary>
public static class GetSocialSession
{
    public static async Task<Results<Ok<GetSocialSessionResponse>, NotFound>> HandleAsync(
        Guid socialId,
        DateOnly date,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        var runs = await access.RunsSocialAsync(user, socialId, cancellationToken);
        var stored = await SocialWeekView.ReadAsync(db, user, [(schedule.Social, week)], cancellationToken);
        var clashes = runs ? await CourtClashes.OfWeekAsync(db, access, user, schedule.Social, week, now, cancellationToken) : [];
        return TypedResults.Ok(SocialWeekView.View(stored, schedule.Social, schedule.Courts, week, runs, clashes));
    }
}
