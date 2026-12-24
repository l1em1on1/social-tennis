using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager changes one week of a Social for that week alone: its times, courts, format,
/// river start, singles and note, until it starts. What's set to the Social's follows the Social again. It lasts a round at least.
/// New times tell those on its list (<see cref="SocialWeekMoved"/>).
/// </summary>
public static class UpdateSocialSession
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult, ValidationProblem>> HandleAsync(
        Guid socialId,
        DateOnly date,
        UpdateSocialSessionRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialLock.BeginAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        var (found, refusal) = await WeekToStart.LoadAsync(db, socialId, date, now, cancellationToken);
        if (refusal is not null)
        {
            return refusal;
        }

        if (found is null)
        {
            return TypedResults.NotFound();
        }

        var (schedule, week) = found;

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

        if (SocialSchedule.CourtsRefused(request.CourtIds, schedule.Courts) is { } refused)
        {
            return refused;
        }

        var times = WeekTimes.Before(db, schedule, now);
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
        await times.CommitAsync(transaction, notifier, user, cancellationToken);
        return TypedResults.NoContent();
    }
}
