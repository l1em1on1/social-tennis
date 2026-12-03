using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager changes a Social's settings (#15), until it ends. The change reaches every week that hasn't started,
/// the open one too, except what a week changed for itself; the weeks that have started keep what they had. Its
/// weekday stays: each week is a date on it.
/// </summary>
public static class UpdateSocial
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        UpdateSocialRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialSchedule.LockAsync(db, socialId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        if (schedule is null)
        {
            return TypedResults.NotFound();
        }

        if (schedule.Social.EndedAt is not null)
        {
            return SocialSchedule.Ended();
        }

        // Both from the settings as they were: which weeks are open, and what those it can't reach had.
        var now = clock.GetUtcNow();
        schedule.KeepOpen(db, now);
        db.SocialSessions.AddRange(schedule.Weeks.Freeze(now, request.StartTime));

        SocialSchedule.Apply(schedule.Social, request);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
