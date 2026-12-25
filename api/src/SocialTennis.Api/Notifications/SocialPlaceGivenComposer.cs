using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="SocialPlaceGiven"/> says, on any channel: who's playing, on which week of which Social, at which
/// Club and when, and a link to it. Only those who still have the place are named (<see cref="SocialPlaceNews"/>).
/// </summary>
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
        List<string> lines = [$"{news.Who} in the draw at {news.Social.Club.Name}, {GameNews.Times(start, end)}."];
        // Replies close at the start: on the night, a manager changes the list.
        if (news.Week.Status == SocialSessionStatus.Open)
        {
            lines.Add("Can't make it now? Say you're out, so someone else can play.");
        }

        return new NotificationMessage(
            news.Subject,
            $"You're playing at {news.Social.Name}: {news.Day}",
            "You've got a place at a social",
            lines,
            news.Link,
            []);
    }
}
