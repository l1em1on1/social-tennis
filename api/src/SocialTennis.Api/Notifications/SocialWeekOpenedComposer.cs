using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Notifications;

/// <summary>Not its times, so it stays true when they change.</summary>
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
        var day = GameNews.When(date, null);
        return new NotificationMessage(
            NotificationSubject.Opening(socialId, date),
            announces ? $"New social: {social.Name}, from {day}" : $"{social.Name} is open for replies: {day}",
            announces ? "Your club has a new social" : "A week of a social is open for replies",
            [
                $"It's at {social.Club.Name}. See the times, and say if you're in.",
                .. announces ? ["Follow it on its page to hear when each new week opens."] : Array.Empty<string>(),
            ],
            new NotificationLink("See the week", $"/socials/{socialId}/weeks/{date:yyyy-MM-dd}"),
            []);
    }
}
