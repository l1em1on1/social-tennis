using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// One week of a Social, as <see cref="SocialWeekView"/> reads it. A date that isn't one of its weeks (another weekday,
/// before its first, more than four weeks ahead, or after it ended) is a 404.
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
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        if (schedule?.Weeks.Week(date, clock.GetUtcNow()) is not { } week)
        {
            return TypedResults.NotFound();
        }

        return TypedResults.Ok(await SocialWeekView.ReadAsync(db, access, user, schedule.Social, schedule.Courts, week, cancellationToken));
    }
}
