using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Notifications;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager changes a Social's settings, until it ends. The change reaches every week that hasn't started,
/// the open one too, except what a week changed for itself; the weeks that have started keep what they had. Its
/// weekday stays: each week is a date on it. Turned invitation only, it takes the replies of those not invited off the
/// weeks that haven't started (<see cref="SocialInvitations.TakeOffUninvitedAsync"/>). New usual times tell those on the list of each week they move
/// (<see cref="SocialWeekMoved"/>).
/// </summary>
public static class UpdateSocial
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult, ValidationProblem>> HandleAsync(
        Guid socialId,
        UpdateSocialRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialLock.BeginAsync(db, socialId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.All, cancellationToken);
        if (schedule is null)
        {
            return TypedResults.NotFound();
        }

        if (schedule.Social.EndedAt is not null)
        {
            return SocialSchedule.Ended();
        }

        if (SocialSchedule.CourtsRefused(request.CourtIds, schedule.Courts) is { } refused)
        {
            return refused;
        }

        // All from the settings as they were: when its weeks are on, which are open, and what those it can't reach had.
        // Every week that has started keeps what it had, back to the first, so this is the change that reads every row.
        var now = clock.GetUtcNow();
        var times = WeekTimes.Before(db, schedule, now);
        schedule.KeepOpen(db, now);
        db.SocialSessions.AddRange(schedule.Weeks.Freeze(now, request.StartTime));

        var invitationOnlyNow = request.InvitationOnly && !schedule.Social.InvitationOnly;
        SocialSchedule.Apply(schedule.Social, request);
        // A week to come that kept its own times still lasts a round, as a week's own change must; a cancelled one too,
        // since it can come back, and one past the range, which will come into it. Nothing is saved if not.
        if (schedule.Weeks.ToStart(now).FirstOrDefault(w =>
                (w.Settings.EndTime - w.Settings.StartTime).TotalMinutes < w.RoundMinutes) is { } tooShort)
        {
            // One past the range can't be changed yet: the message says when it can.
            var inRange = schedule.Weeks.Week(tooShort.Date, now) is not null;
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["roundMinutes"] =
                [
                    $"The week of {MessageDate.Of(tooShort.Date)} is shorter than a round. " + (inRange
                        ? "Change that week first, or pick a shorter round."
                        : $"It can change from {MessageDate.Of(tooShort.Date.AddDays(-7 * Social.WeeksAhead))}, four weeks before: until then, pick a shorter round."),
                ],
            });
        }

        IReadOnlyList<SocialGap> made = [];
        if (invitationOnlyNow)
        {
            var gaps = await SocialGaps.BeforeAsync(db, schedule, now, cancellationToken);
            var places = await DrawnPlaces.BeforeAsync(db, schedule, now, cancellationToken);
            await SocialInvitations.TakeOffUninvitedAsync(db, schedule, now, playerId: null, cancellationToken);
            await places.TakeBackAsync(cancellationToken);
            made = await gaps.MadeAsync(cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        await times.CommitAsync(transaction, notifier, user, cancellationToken);
        SocialGaps.Raise(notifier, made, schedule.Social.ClubId, user.UserId());
        return TypedResults.NoContent();
    }
}
