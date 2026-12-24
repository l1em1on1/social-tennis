using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="SocialWeekCancelled"/> says, on any channel: which week of which Social is off, or on again, at
/// which Club, and a link to it. One back on says its times, which could have changed while it was off, when nobody is
/// told; a change after that takes this back (<see cref="Features.Socials.WeekTimes"/>). Read as it's sent: nothing when
/// the week has changed back meanwhile, or gone with its Social's end.
/// </summary>
public sealed class SocialWeekCancelledComposer(TennisDbContext db) : NotificationComposer<SocialWeekCancelled>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialWeekCancelled cancelled, CancellationToken cancellationToken)
    {
        var (socialId, date, backOn) = cancelled;
        var week = await db.SocialSessions
            .Where(w => w.SocialId == socialId && w.Date == date && w.Social.EndedAt == null && w.CancelledAt == null == backOn)
            .Select(w => new
            {
                w.Social.Name,
                ClubName = w.Social.Club.Name,
                // A week's own times go as a pair (SocialWeeks.SetOwn).
                StartTime = w.StartTime ?? w.Social.StartTime,
                EndTime = w.EndTime ?? w.Social.EndTime,
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (week is null)
        {
            return null;
        }

        var day = GameNews.When(date, null);
        return new NotificationMessage(
            NotificationSubject.Week(socialId, date),
            backOn ? $"{week.Name} is back on: {day}" : $"{week.Name} is off on {day}",
            backOn ? "A week of your social is back on" : "A week of your social is off",
            backOn
                ?
                [
                    $"{week.Name} at {week.ClubName} was off on {day}. Now it's on again, {GameNews.Times(week.StartTime, week.EndTime)}.",
                    "The list is as it was, so check you can still play.",
                ]
                :
                [
                    $"{week.Name} at {week.ClubName} won't be played on {day}.",
                    "Its list stays as it is, in case it's back on.",
                ],
            new NotificationLink("See the week", $"/socials/{socialId}/weeks/{date:yyyy-MM-dd}"),
            []);
    }
}
