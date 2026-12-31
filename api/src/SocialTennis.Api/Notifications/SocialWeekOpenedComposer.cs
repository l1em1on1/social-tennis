using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class SocialWeekOpenedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialWeekOpened>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialWeekOpened opened, CancellationToken cancellationToken)
    {
        var (socialId, date, announces) = opened;
        var now = clock.GetUtcNow();
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { Status: SocialSessionStatus.Open })
        {
            return null;
        }

        var social = schedule.Social;
        return NotificationMessage.Of(
            announces ? SocialWords.NewSocial(social.Name, social.Club.Name, date) : SocialWords.WeekOpen(social.Name, social.Club.Name, date),
            NotificationSubject.Opening(socialId, date),
            SocialPlaceNews.PathTo(socialId, date));
    }
}
