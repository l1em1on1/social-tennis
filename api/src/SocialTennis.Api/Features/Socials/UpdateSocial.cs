using System.Globalization;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager changes a Social's settings (#15), until it ends. The change reaches every week that hasn't started,
/// the open one too, except what a week changed for itself; the weeks that have started keep what they had. Its
/// weekday stays: each week is a date on it.
/// </summary>
public static class UpdateSocial
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult, ValidationProblem>> HandleAsync(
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

        // A court disabled since the Social picked it stays (#352), so it comes back when it's enabled.
        if (SocialSchedule.CourtsRefused(request.CourtIds, schedule.Courts, schedule.Social.CourtIds) is { } refused)
        {
            return refused;
        }

        // Both from the settings as they were: which weeks are open, and what those it can't reach had.
        var now = clock.GetUtcNow();
        schedule.KeepOpen(db, now);
        db.SocialSessions.AddRange(schedule.Weeks.Freeze(now, request.StartTime));

        SocialSchedule.Apply(schedule.Social, request);
        // A week to come that kept its own times still lasts a round, as a week's own change must; a cancelled one too,
        // since it can come back, and one past the range, which will come into it (#342). Nothing is saved if not.
        if (schedule.Weeks.ToStart(now).FirstOrDefault(w =>
                (w.Settings.EndTime - w.Settings.StartTime).TotalMinutes < w.RoundMinutes) is { } tooShort)
        {
            // One past the range can't be changed yet (#342 review): the message says when it can.
            var inRange = schedule.Weeks.Week(tooShort.Date, now) is not null;
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["roundMinutes"] =
                [
                    $"The week of {DayOf(tooShort.Date)} is shorter than a round. " + (inRange
                        ? "Change that week first, or pick a shorter round."
                        : $"It can change from {DayOf(tooShort.Date.AddDays(-7 * Social.WeeksAhead))}, four weeks before: until then, pick a shorter round."),
                ],
            });
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    /// <summary>"19 September": a week's date in a message.</summary>
    private static string DayOf(DateOnly date) => date.ToString("d MMMM", CultureInfo.GetCultureInfo("en-GB"));
}
