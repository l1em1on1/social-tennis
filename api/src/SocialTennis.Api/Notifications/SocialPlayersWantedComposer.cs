using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class SocialPlayersWantedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialPlayersWanted>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialPlayersWanted wanted, CancellationToken cancellationToken)
    {
        var (socialId, date) = wanted;
        var now = clock.GetUtcNow();
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { Status: SocialSessionStatus.Open })
        {
            return null;
        }

        var social = schedule.Social;
        var drawn = await db.SocialDraws.AnyAsync(d => d.SocialId == socialId && d.Date == date, cancellationToken);
        return NotificationMessage.Of(
            SocialWords.PlayersWanted(social.Name, social.Club.Name, date, drawn),
            NotificationSubject.Opening(socialId, date),
            SocialPlaceNews.PathTo(socialId, date));
    }
}
