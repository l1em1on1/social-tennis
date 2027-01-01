using System.Security.Claims;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

internal static class WeekCancellation
{
    /// <summary>The caller holds the Social's lock, so the list is the one the change met.</summary>
    public static async Task SaveAsync(
        TennisDbContext db, IDbContextTransaction transaction, Notifier notifier, ClaimsPrincipal user, Social social, DateOnly date,
        bool backOn, CancellationToken cancellationToken)
    {
        await db.SaveChangesAsync(cancellationToken);
        var listed = await WeekNews.TakeBackAsync(db, social.Id, [date], stillOpen: false, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(
            new SocialWeekCancelled(social.Id, date, backOn), NotificationAudience.HoldersOf([.. listed[date]], social.ClubId, user.UserId(), asManager: true));
    }
}
