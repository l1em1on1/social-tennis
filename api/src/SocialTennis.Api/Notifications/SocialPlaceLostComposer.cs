using SocialTennis.Api.Data;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="SocialPlaceLost"/> says, on any channel: who's back on the waiting list, for which week of which
/// Social, at which Club, and a link to it. Only those still waiting are named (<see cref="SocialPlaceNews"/>).
/// </summary>
public sealed class SocialPlaceLostComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialPlaceLost>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialPlaceLost lost, CancellationToken cancellationToken)
    {
        var (socialId, date, playerIds) = lost;
        return await SocialPlaceNews.OfAsync(db, clock.GetUtcNow(), socialId, date, playerIds, hasPlace: false, cancellationToken) is not { } news
            ? null
            : new NotificationMessage(
                news.Subject,
                $"You're back on the waiting list for {news.Social.Name}: {news.Day}",
                "You're back on a social's waiting list",
                [
                    $"The draw at {news.Social.Club.Name} has changed, and {news.Who} waiting for a place again.",
                    "Sorry about that! We'll tell you if you get one.",
                ],
                news.Link,
                []);
    }
}
