using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Notifications;

/// <summary>The Notifications kept in the app: those a User may read, and taking back what no longer holds.</summary>
internal static class NotificationInbox
{
    /// <summary>
    /// The User's own, from Clubs they still hold a Player in: what happens in a Club they left isn't theirs to see
    /// (<see cref="NotificationAudience"/>).
    /// </summary>
    public static IQueryable<UserNotification> Of(TennisDbContext db, Guid userId)
    {
        var theirs = ClubMembers.Active(db).Where(m => m.Player.UserId == userId);
        return db.UserNotifications.Where(n => n.UserId == userId && theirs.Any(m => m.ClubId == n.ClubId));
    }

    /// <summary>
    /// Takes back what every User was told about these (<see cref="NotificationMessage.About"/>), read or not, because it
    /// no longer holds. New news replaces only its own recipients' copies, and never reaches the User who made the
    /// change. Call it in the change's transaction, so the two go together.
    /// </summary>
    public static Task WithdrawAsync(TennisDbContext db, IReadOnlyCollection<string> abouts, CancellationToken cancellationToken) =>
        db.UserNotifications.Where(n => abouts.Contains(n.About)).ExecuteDeleteAsync(cancellationToken);
}
