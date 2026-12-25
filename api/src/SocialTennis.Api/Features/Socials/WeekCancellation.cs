using System.Security.Claims;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>What cancelling a week and bringing it back do alike, once the week's row says which.</summary>
internal static class WeekCancellation
{
    /// <summary>
    /// Saves the change, takes back what Users were told of this week before, and tells those holding a Player on its
    /// list, waiting and Maybe included (<see cref="SocialWeekCancelled"/>). The caller holds the Social's lock, so the
    /// list is the one the change met.
    /// </summary>
    public static async Task SaveAsync(
        TennisDbContext db, IDbContextTransaction transaction, Notifier notifier, ClaimsPrincipal user, Social social, DateOnly date,
        bool backOn, CancellationToken cancellationToken)
    {
        await db.SaveChangesAsync(cancellationToken);
        var listed = await WeekNews.TakeBackAsync(db, social.Id, [date], stillOpen: false, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(
            new SocialWeekCancelled(social.Id, date, backOn), NotificationAudience.HoldersOf([.. listed[date]], social.ClubId, user.UserId()));
    }
}
