using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>What every piece of news for a week's whole list does alike: a week off, back on, or at a new time.</summary>
internal static class WeekNews
{
    /// <summary>
    /// Takes back what every User was told of these weeks before: the news to come never reaches the manager who made
    /// the change, so it wouldn't replace theirs. Not that a Player was taken off the list: that still holds, and the news to
    /// come is for those on it. Nor that the week is short of players, which is its managers' to fill either way. Under the Social's lock, before the change is committed.
    /// </summary>
    /// <param name="stillOpen">
    /// The week goes on, at other times: that it's open for replies stays with those not on its list, who hear nothing of
    /// the change. For those on it, the news to come replaces it.
    /// </param>
    /// <returns>Whom to tell, by week: the Players on its list, waiting and Maybe included.</returns>
    public static async Task<ILookup<DateOnly, Guid>> TakeBackAsync(
        TennisDbContext db, Guid socialId, IReadOnlyCollection<DateOnly> dates, bool stillOpen, CancellationToken cancellationToken)
    {
        await db.UserNotifications
            .Where(n => n.SocialId == socialId && n.WeekDate != null && dates.Contains(n.WeekDate.Value) && n.TakenOffPlayerId == null && n.ClubId == null
                && !(stillOpen && n.Opening))
            .ExecuteDeleteAsync(cancellationToken);
        return (await db.SocialReplies
            .Where(r => r.SocialId == socialId && dates.Contains(r.Date) && r.Answer != SocialAnswer.Out && r.PlayerId != null)
            .Select(r => new { r.Date, PlayerId = r.PlayerId!.Value })
            .ToListAsync(cancellationToken))
            .ToLookup(r => r.Date, r => r.PlayerId);
    }
}
