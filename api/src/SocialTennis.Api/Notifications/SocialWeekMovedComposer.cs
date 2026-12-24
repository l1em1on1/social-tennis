using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="SocialWeekMoved"/> says, on any channel: the new times of which week of which Social, at which
/// Club, and a link to it. Read as it's sent: nothing when its times have changed again, which has news of its own, or
/// the week has started, is off, or has gone with its Social's end.
/// </summary>
public sealed class SocialWeekMovedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialWeekMoved>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialWeekMoved moved, CancellationToken cancellationToken)
    {
        var (socialId, date, startTime, endTime) = moved;
        var now = clock.GetUtcNow();
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { Status: SocialSessionStatus.Open or SocialSessionStatus.Upcoming } week
            || (week.Settings.StartTime, week.Settings.EndTime) != (startTime, endTime))
        {
            return null;
        }

        var social = schedule.Social;
        var day = GameNews.When(date, null);
        var times = GameNews.Times(startTime, endTime);
        return new NotificationMessage(
            NotificationSubject.Week(socialId, date),
            $"{social.Name} has a new time: {day}, {times}",
            "A week of your social has a new time",
            [
                $"{social.Name} at {social.Club.Name} is now {times} on {day}.",
                "Check you can still play, and change your answer if you can't.",
            ],
            new NotificationLink("See the week", $"/socials/{socialId}/weeks/{date:yyyy-MM-dd}"),
            []);
    }
}
