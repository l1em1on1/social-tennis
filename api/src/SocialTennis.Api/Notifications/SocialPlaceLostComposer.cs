using SocialTennis.Api.Data;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class SocialPlaceLostComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialPlaceLost>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialPlaceLost lost, CancellationToken cancellationToken)
    {
        var (socialId, date, playerIds) = lost;
        return await SocialPlaceNews.OfAsync(db, clock.GetUtcNow(), socialId, date, playerIds, hasPlace: false, cancellationToken) is not { } news
            ? null
            : news.Message(SocialWords.PlaceLost(news.Names, news.Social.Name, news.Social.Club.Name, date));
    }
}
