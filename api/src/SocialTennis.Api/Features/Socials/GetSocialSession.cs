using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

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
