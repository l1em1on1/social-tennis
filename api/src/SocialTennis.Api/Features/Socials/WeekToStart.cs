using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A week its manager changes on its own (opens, cancels, brings back, sets for itself): one still to start, of a
/// Social that hasn't ended.
/// </summary>
internal sealed record WeekToStart(SocialSchedule Schedule, SocialWeek Week)
{
    /// <summary>
    /// The week and its Social, tracked to change them, read under the Social's lock: none if either isn't there, or
    /// why it can't change now.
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
