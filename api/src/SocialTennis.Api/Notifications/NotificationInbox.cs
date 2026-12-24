using System.Security.Claims;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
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
    /// still can be (not marked not played, no Side withdrawn; a Stage can't close with one still to play); an
    /// invitation to a Social that hasn't ended; a week of one whose list a Player of theirs in its Club is on, or isn't,
    /// when it says they were taken off it; whether a Player of theirs in its Club stands in for a Game, which has been played or still can be; a
    /// Player still asking to join a Club, for those who run it now; a week still short of players, for those who run its Social now. Decided as they're
    /// read, so nothing that changes who plays, or ends a Social, has to know of Notifications. A new
    /// <see cref="NotificationSubject"/> needs its rule here to be seen.
    /// </summary>
    /// <remarks>
    /// The rest goes by itself: a deleted Game, week, membership or invitation (which leaving the Club deletes) takes its Notifications
    /// with it (<see cref="TennisDbContext"/>), and arranging a Game takes back those about its old Date,
    /// as cancelling a week, bringing it back or moving its times does those about that week.
    /// Who has a place in a week's draw is taken back by what changes it (<see cref="Features.Socials.DrawnPlaces"/>).
    /// The other exception is a Substitute: whatever changes who stands in for a Game must take back what that Player was told
    /// before (<see cref="Features.Games.Substitutions.TakeBackNewsAsync"/>), since this shows whichever is kept.
    /// </remarks>
    public static IQueryable<UserNotification> Of(TennisDbContext db, ClaimsPrincipal user)
    {
        var userId = user.UserId();
        var isAdmin = user.IsInRole(SessionRoles.Admin);
        var managed = ClubManagers.ManagedBy(db, userId);
        var given = SocialRunners.Given(db).Where(m => m.UserId == userId);
        var standing = GameNews.Standing(db);
        var games = GameLineups.PlayedBy(db, ClubMembers.Active(db).Where(m => m.Player.UserId == userId))
            .Where(g => standing.Any(s => s.Id == g.Id));
        var weeks = db.SocialReplies.Where(r => r.Answer != SocialAnswer.Out
            && r.Session.Social.EndedAt == null
            && ClubMembers.Active(db).Any(m => m.PlayerId == r.PlayerId && m.Player.UserId == userId && m.ClubId == r.Session.Social.ClubId));
        var members = ClubMembers.Active(db).Where(m => m.Player.UserId == userId);
        // Which of the two a Substitute was told last is the one kept (Substitutions.TakeBackNewsAsync).
        var standIns = standing.SelectMany(
            g => ClubMembers.Active(db).Where(m => m.Player.UserId == userId && m.ClubId == g.Stage.League.ClubId),
            (g, m) => new { GameId = g.Id, m.PlayerId });
        return db.UserNotifications.Where(n => n.UserId == userId
            && ((n.PlayerId == null && games.Any(g => g.Id == n.GameId))
                || standIns.Any(x => x.GameId == n.GameId && x.PlayerId == n.PlayerId)
                || (n.Membership != null && n.Membership.Status == ClubMembershipStatus.Pending
                    && (isAdmin || managed.Contains(n.Membership.ClubId)))
                || (n.Invitation != null && n.Invitation.Social.EndedAt == null)
                || (n.ClubId != null && n.Week != null && n.Week.CancelledAt == null && n.Week.Social.EndedAt == null
                    && (managed.Contains(n.Week.Social.ClubId) || given.Any(m => m.SocialId == n.SocialId))
                    && (n.InsToFill == null
                        ? db.SocialDrawPlaces.Any(p => p.SocialId == n.SocialId && p.Date == n.WeekDate && p.EntryId == null)
                        : !db.SocialDraws.Any(d => d.SocialId == n.SocialId && d.Date == n.WeekDate)
                            && db.SocialReplies.Count(r => r.SocialId == n.SocialId && r.Date == n.WeekDate && r.Answer == SocialAnswer.In) < n.InsToFill))
                || (n.ClubId == null && n.TakenOffPlayerId == null && weeks.Any(r => r.SocialId == n.SocialId && r.Date == n.WeekDate))
                || (n.TakenOffPlayerId != null && n.Week != null && n.Week.Social.EndedAt == null
                    && members.Any(m => m.PlayerId == n.TakenOffPlayerId && m.ClubId == n.Week.Social.ClubId)
                    && !weeks.Any(r => r.SocialId == n.SocialId && r.Date == n.WeekDate && r.PlayerId == n.TakenOffPlayerId))));
    }
}
