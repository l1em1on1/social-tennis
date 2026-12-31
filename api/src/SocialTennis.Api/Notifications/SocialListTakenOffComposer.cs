using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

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
        return NotificationMessage.Of(
            SocialWords.TakenOff(name, social.Name, social.Club.Name, date),
            NotificationSubject.TakenOff(socialId, date, playerId),
            SocialPlaceNews.PathTo(socialId, date));
    }
}
