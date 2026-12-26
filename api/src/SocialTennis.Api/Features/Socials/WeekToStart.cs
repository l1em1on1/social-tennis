using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

internal sealed record WeekToStart(SocialSchedule Schedule, SocialWeek Week)
{
    /// <summary>
    /// Tracked, under the Social's lock. Neither found nor refused when the week or its Social isn't there.
    /// </summary>
    public static async Task<(WeekToStart? Found, ProblemHttpResult? Refusal)> LoadAsync(
        TennisDbContext db, Guid socialId, DateOnly date, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule is null)
        {
            return (null, null);
        }

        if (schedule.Social.EndedAt is not null)
        {
            return (null, SocialSchedule.Ended());
        }

        if (schedule.Weeks.Week(date, now) is not { } week)
        {
            return (null, null);
        }

        return week.StartsAt <= now ? (null, SocialSchedule.Started()) : (new WeekToStart(schedule, week), null);
    }
}
