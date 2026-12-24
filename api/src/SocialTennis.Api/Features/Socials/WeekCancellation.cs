using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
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
        // Every User's: the news never reaches the manager who made the change, so it wouldn't replace theirs.
        await db.UserNotifications.Where(n => n.SocialId == social.Id && n.WeekDate == date).ExecuteDeleteAsync(cancellationToken);
        var players = await db.SocialReplies
            .Where(r => r.SocialId == social.Id && r.Date == date && r.Answer != SocialAnswer.Out && r.PlayerId != null)
            .Select(r => r.PlayerId!.Value)
            .ToListAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(
            new SocialWeekCancelled(social.Id, date, backOn), NotificationAudience.HoldersOf(players, social.ClubId, user.UserId()));
    }
}
