using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class SocialPlaceGivenComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialPlaceGiven>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialPlaceGiven given, CancellationToken cancellationToken)
    {
        var (socialId, date, playerIds) = given;
        if (await SocialPlaceNews.OfAsync(db, clock.GetUtcNow(), socialId, date, playerIds, hasPlace: true, cancellationToken) is not { } news)
        {
            return null;
        }

        var (start, end) = (news.Week.Settings.StartTime, news.Week.Settings.EndTime);
        // Replies close at the start: on the night, a manager changes the list.
        var canStillReply = news.Week.Status == SocialSessionStatus.Open;
        return news.Message(SocialWords.PlaceGiven(news.Names, news.Social.Name, news.Social.Club.Name, date, start, end, canStillReply));
    }
}
