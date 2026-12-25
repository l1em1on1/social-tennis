using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="SocialWeekOpened"/> says, on any channel: which week of which Social takes replies, at which Club,
/// when it's played, and a link to it. Read as it's sent: nothing when the week has started, is off, or has gone with
/// its Social's end.
/// </summary>
public sealed class SocialWeekOpenedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialWeekOpened>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialWeekOpened opened, CancellationToken cancellationToken)
    {
        var (socialId, date) = opened;
        var now = clock.GetUtcNow();
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { Status: SocialSessionStatus.Open } week)
        {
            return null;
        }

        var social = schedule.Social;
        var day = GameNews.When(date, null);
        return new NotificationMessage(
            NotificationSubject.Opening(socialId, date),
            $"{social.Name} is open for replies: {day}",
            "A week of a social is open for replies",
            [
                $"{social.Name} at {social.Club.Name}, {GameNews.Times(week.Settings.StartTime, week.Settings.EndTime)} on {day}.",
                "Say if you're in.",
            ],
            new NotificationLink("See the week", $"/socials/{socialId}/weeks/{date:yyyy-MM-dd}"),
            []);
    }
}
