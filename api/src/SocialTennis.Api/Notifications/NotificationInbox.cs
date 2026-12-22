using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Notifications;

/// <summary>The Notifications a User may read in the app.</summary>
internal static class NotificationInbox
{
    /// <summary>
    /// The User's own that still hold: a Game which a Player of theirs in its Club plays, and which has been played or
    /// still can be (not marked not played, no Side withdrawn, its Stage open: when <see cref="GameRules"/> lets it be
    /// arranged); an invitation to a Social that hasn't ended. Decided as they're read, so nothing that changes who plays, or ends a
    /// Social, has to know of Notifications. A new <see cref="NotificationSubject"/> needs its rule here to be seen.
    /// </summary>
    /// <remarks>
    /// The rest goes by itself: a deleted Game or invitation (which leaving the Club deletes) takes its Notifications
    /// with it (<see cref="TennisDbContext"/>), and arranging a Game takes back those about its old Date.
    /// </remarks>
    public static IQueryable<UserNotification> Of(TennisDbContext db, Guid userId)
    {
        var games = GameLineups.PlayedBy(db, ClubMembers.Active(db).Where(m => m.Player.UserId == userId))
            .Where(g => g.Score != null
                || (g.VoidedAt == null && g.Stage.ClosedAt == null && !g.Sides.Any(s => s.Team.WithdrawnAt != null)));
        return db.UserNotifications.Where(n => n.UserId == userId
            && (games.Any(g => g.Id == n.GameId) || (n.Invitation != null && n.Invitation.Social.EndedAt == null)));
    }
}
