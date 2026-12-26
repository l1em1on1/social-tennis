using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Notifications;

internal sealed record SocialPlaceNews(Social Social, SocialWeek Week, IReadOnlyList<Guid> Players, string Who)
{
    public string Day => GameNews.When(Week.Date, null);

    public NotificationSubject Subject => NotificationSubject.Place(Social.Id, Week.Date, Players);

    public NotificationLink Link => LinkTo(Social.Id, Week.Date);

    public static NotificationLink LinkTo(Guid socialId, DateOnly date) => new("See the week", $"/socials/{socialId}/weeks/{date:yyyy-MM-dd}");

    public static async Task<SocialPlaceNews?> OfAsync(
        TennisDbContext db, DateTimeOffset now, Guid socialId, DateOnly date, IReadOnlyList<Guid> playerIds, bool hasPlace, CancellationToken cancellationToken)
    {
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { } week)
        {
            return null;
        }

        var places = await DrawnPlaces.ReadAsync(db, schedule, now, cancellationToken);
        List<Guid> there = [.. playerIds.Where(id => places.TryGetValue((date, id), out var has) && has == hasPlace)];
        var names = await db.Players.Where(p => there.Contains(p.Id)).OrderBy(p => p.Name).Select(p => p.Name).ToListAsync(cancellationToken);
        return names.Count == 0
            ? null
            : new SocialPlaceNews(
                schedule.Social,
                week,
                there,
                names.Count == 1 ? $"{names[0]} is" : $"{string.Join(", ", names.SkipLast(1))} and {names[^1]} are");
    }
}
