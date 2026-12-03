using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager changes one week of a Social for that week alone (#15): its times, courts, format, river start, singles
/// and note, until it starts. What's set to the Social's follows the Social again. It lasts a round at least.
/// </summary>
public static class UpdateSocialSession
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult, ValidationProblem>> HandleAsync(
        Guid socialId,
        DateOnly date,
        UpdateSocialSessionRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialSchedule.LockAsync(db, socialId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        if (schedule is null)
        {
            return TypedResults.NotFound();
        }

        if (schedule.Social.EndedAt is not null)
        {
            return SocialSchedule.Ended();
        }

        if (schedule.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (week.StartsAt <= now)
        {
            return SocialSchedule.Started();
        }

        if ((request.EndTime - request.StartTime).TotalMinutes < schedule.Social.RoundMinutes)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["endTime"] = [$"A social lasts a round at least: {schedule.Social.RoundMinutes} minutes."],
            });
        }

        schedule.KeepOpen(db, now);
        var row = await SocialSchedule.RowAsync(db, socialId, date, cancellationToken);
        SocialWeeks.SetOwn(
            row,
            schedule.Social,
            new WeekSettings(request.StartTime, request.EndTime, request.Courts, request.Format, request.RiverStart, request.Singles));
        row.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
