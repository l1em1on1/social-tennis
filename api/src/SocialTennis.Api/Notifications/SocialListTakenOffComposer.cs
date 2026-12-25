using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="SocialListTakenOff"/> says, on any channel: who's off the list, of which week of which Social, at
/// which Club, and a link to it. Read as it's sent: nothing when they're on it again, or the week is over, off, or gone
/// with its Social's end.
/// </summary>
public sealed class SocialListTakenOffComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialListTakenOff>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialListTakenOff takenOff, CancellationToken cancellationToken)
    {
        var (socialId, date, playerId) = takenOff;
        var now = clock.GetUtcNow();
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { Status: SocialSessionStatus.Open or SocialSessionStatus.Started }
            || await db.SocialReplies.AnyAsync(
                r => r.SocialId == socialId && r.Date == date && r.PlayerId == playerId && r.Answer != SocialAnswer.Out, cancellationToken)
            || await db.Players.Where(p => p.Id == playerId).Select(p => p.Name).SingleOrDefaultAsync(cancellationToken) is not { } name)
        {
            return null;
        }

        var social = schedule.Social;
        return new NotificationMessage(
            NotificationSubject.TakenOff(socialId, date, playerId),
            $"You're off the list for {social.Name}: {GameNews.When(date, null)}",
            "You've been taken off a social's list",
            [
                $"A manager took {name} off the list at {social.Club.Name}.",
                "Not sure why? Have a word with whoever runs it.",
            ],
            SocialPlaceNews.LinkTo(socialId, date),
            []);
    }
}
