using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

internal static class WeekNews
{
    /// <summary>
    /// The manager who made the change hears nothing new, so nothing would replace the news of theirs. News that a
    /// Player was taken off, or that the week is short of players, still holds. Under the Social's lock, before the
    /// commit. With stillOpen, those not on the list keep the news that it's open: they hear nothing of the change.
    /// </summary>
    public static async Task<ILookup<DateOnly, Guid>> TakeBackAsync(
        TennisDbContext db, Guid socialId, IReadOnlyCollection<DateOnly> dates, bool stillOpen, CancellationToken cancellationToken)
    {
        await db.UserNotifications
            .Where(n => n.SocialId == socialId && n.WeekDate != null && dates.Contains(n.WeekDate.Value) && n.TakenOffPlayerId == null && n.ClubId == null
                && !(stillOpen && n.Opening))
            .TakeBackAsync(cancellationToken);
        return (await db.SocialReplies
            .Where(r => r.SocialId == socialId && dates.Contains(r.Date) && r.Answer != SocialAnswer.Out && r.PlayerId != null)
            .Select(r => new { r.Date, PlayerId = r.PlayerId!.Value })
            .ToListAsync(cancellationToken))
            .ToLookup(r => r.Date, r => r.PlayerId);
    }
}
