using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// One week of a Social (#15): its settings, its note and where it is. A date that isn't one of its weeks (another
/// weekday, before its first, more than a year ahead, or after it ended) is a 404.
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

        var social = schedule.Social;
        var settings = week.Settings;
        return TypedResults.Ok(new GetSocialSessionResponse(
            social.Id,
            social.Name,
            social.ClubId,
            week.Date,
            settings.StartTime,
            settings.EndTime,
            settings.Courts,
            settings.Format,
            settings.RiverStart,
            settings.Singles,
            week.RoundMinutes,
            week.KeepScores,
            week.Note,
            week.Status,
            week.Changed,
            await access.RunsSocialAsync(user, socialId, cancellationToken),
            new SocialSessionList([], [], [], 0, 0),
            []));
    }
}
