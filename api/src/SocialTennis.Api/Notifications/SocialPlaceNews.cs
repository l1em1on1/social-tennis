using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Notifications;

/// <summary>What the news of a place on a Social's week says, whichever way it went.</summary>
/// <param name="Players">Those of the Players told of who are still where the news says.</param>
/// <param name="Who">Their names, with "is" or "are".</param>
internal sealed record SocialPlaceNews(Social Social, SocialWeek Week, IReadOnlyList<Guid> Players, string Who)
{
    /// <summary>"Thu 26 Nov".</summary>
    public string Day => GameNews.When(Week.Date, null);

    public NotificationSubject Subject => NotificationSubject.Place(Social.Id, Week.Date, Players);

    public NotificationLink Link => LinkTo(Social.Id, Week.Date);

    public static NotificationLink LinkTo(Guid socialId, DateOnly date) => new("See the week", $"/socials/{socialId}/weeks/{date:yyyy-MM-dd}");

    /// <summary>
    /// Read as it's sent: none when nobody told of is there any more, or the week is over, off, or gone with its Social's end.
    /// </summary>
    /// <param name="hasPlace">Whether the news is of a place they have, or of waiting for one.</param>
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
