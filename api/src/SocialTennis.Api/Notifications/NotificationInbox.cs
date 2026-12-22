using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Notifications;

/// <summary>The Notifications a User may read in the app.</summary>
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
}
