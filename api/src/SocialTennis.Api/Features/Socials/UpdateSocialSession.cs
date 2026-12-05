using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager changes one week of a Social for that week alone (#15): its times, courts (#352), format,
/// river start, singles and note, until it starts. What's set to the Social's follows the Social again. It lasts a round at least.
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

        // No change starts a week: its own start is still to come.
        var errors = new Dictionary<string, string[]>();
        if (schedule.Weeks.At(date, request.StartTime) <= now)
        {
            errors["startTime"] = ["That time has gone already. Pick one still to come."];
        }

        if ((request.EndTime - request.StartTime).TotalMinutes < week.RoundMinutes)
        {
            errors["endTime"] = [$"A social lasts a round at least: {week.RoundMinutes} minutes."];
        }

        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        // A court disabled that the week or the Social picks already stays (#352), so a week set back to the Social's follows it.
        if (SocialSchedule.CourtsRefused(request.CourtIds, schedule.Courts, week.Settings.Courts.Ids.Concat(schedule.Social.CourtIds)) is { } refused)
        {
            return refused;
        }

        schedule.KeepOpen(db, now);
        var row = await SocialSchedule.RowAsync(db, socialId, date, cancellationToken);
        SocialWeeks.SetOwn(
            row,
            schedule.Social,
            new WeekSettings(
                request.StartTime,
                request.EndTime,
                CourtPicks.Of(request.CourtIds),
                request.Format,
                request.RiverStart,
                request.Singles));
        row.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
