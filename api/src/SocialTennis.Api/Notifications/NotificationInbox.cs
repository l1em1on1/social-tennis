using System.Security.Claims;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Notifications;

/// <summary>The Notifications a User may read in the app.</summary>
internal static class NotificationInbox
{
    /// <summary>
    /// The User's own that still hold: a Game which a Player of theirs in its Club plays, and which has been played or
    /// still can be (not marked not played, no Side withdrawn; a Stage can't close with one still to play); an
    /// invitation to a Social that hasn't ended; a week of one whose list a Player of theirs in its Club is on, or isn't,
    /// when it says they were taken off it; that a week is open for replies, or needs players, until its date is over, for a Social a Player of
    /// theirs in its Club may see; whether a Player of theirs in its Club stands in for a Game, which has been played or still can be; a
    /// Player still asking to join a Club or a League, or to withdraw from one, for those who run it now; the answer, for
    /// whoever asked, and the partner let in with them, until either leaves, is removed or withdraws, or whoever asked asks again
    /// or is added after a no, or the League they're in ends; the answer to withdrawing, for the Team's Players, while it stands
    /// (<see cref="Withdrawals.AnswersStillTrue"/>); a League's Stage, until it closes, for a User with a Player still in the League; a week still short of players, for those who run its Social now. Decided as they're
    /// read, so nothing that changes who plays, or ends a Social, has to know of Notifications. A new
    /// <see cref="NotificationSubject"/> needs its rule here to be seen.
    /// </summary>
    /// <remarks>
    /// The rest goes by itself: a deleted Game, week, membership or invitation (which leaving the Club deletes) takes its Notifications
    /// with it (<see cref="TennisDbContext"/>), and arranging a Game takes back those about its old Date,
    /// changing its Score those about the old one (<see cref="Features.Games.GameScores.ChangeAsync"/>),
    /// as cancelling a week, bringing it back or moving its times does those about that week,
    /// and changing its singles does that it's a court short (<see cref="Features.Socials.WeekTimes"/>).
    /// Who has a place in a week's draw is taken back by what changes it (<see cref="Features.Socials.DrawnPlaces"/>).
    /// A no from a Club or a League goes as the Player later leaves it (<see cref="ClubMembers.RemoveAsync"/>,
    /// <see cref="LeagueEntry.ForgetEntryAsync"/>), or it would show again.
    /// What was told of a request to withdraw goes as the next is made, or this one is answered or taken back
    /// (<see cref="Withdrawals.DeleteNewsOfRequestsAsync"/>), for the same reason.
    /// The other exception is a Substitute: whatever changes who stands in for a Game must take back what that Player was told
    /// before (<see cref="Features.Games.Substitutions.TakeBackNewsAsync"/>), since this shows whichever is kept.
    /// </remarks>
    public static IQueryable<UserNotification> Of(TennisDbContext db, ClaimsPrincipal user, TimeProvider clock)
    {
        var userId = user.UserId();
        var isAdmin = user.IsInRole(SessionRoles.Admin);
        var managed = ClubManagers.ManagedBy(db, userId);
        var given = LeagueRunners.Given(db).Where(m => m.UserId == userId);
        var utcNow = clock.GetUtcNow().UtcDateTime;
        var gaps = GapsStanding(db, userId, managed, utcNow);
        var standing = GameNews.Standing(db);
        var games = GameLineups.PlayedBy(db, ClubMembers.Active(db).Where(m => m.Player.UserId == userId))
            .Where(g => standing.Any(s => s.Id == g.Id));
        var weeks = db.SocialReplies.Where(r => r.Answer != SocialAnswer.Out
            && r.Session.Social.EndedAt == null
            && ClubMembers.Active(db).Any(m => m.PlayerId == r.PlayerId && m.Player.UserId == userId && m.ClubId == r.Session.Social.ClubId));
        var members = ClubMembers.Active(db).Where(m => m.Player.UserId == userId);
        var ended = LeagueEnd.Ended(db);
        var withdrawals = Withdrawals.AnswersStillTrue(db);
        // In a League still: one whose Team withdrew keeps their row, and one not paired yet has no Team.
        var playing = db.LeagueParticipants.Where(p => p.Team!.WithdrawnAt == null);
        // Which of the two a Substitute was told last is the one kept (Substitutions.TakeBackNewsAsync).
        var standIns = standing.SelectMany(
            g => ClubMembers.Active(db).Where(m => m.Player.UserId == userId && m.ClubId == g.Stage.League.ClubId),
            (g, m) => new { GameId = g.Id, m.PlayerId });
        return db.UserNotifications.Where(n => n.UserId == userId
            && ((n.PlayerId == null && games.Any(g => g.Id == n.GameId))
                || standIns.Any(x => x.GameId == n.GameId && x.PlayerId == n.PlayerId)
                || (n.Membership != null && n.Membership.Status == ClubMembershipStatus.Pending
                    && (isAdmin || managed.Contains(n.Membership.ClubId)))
                || (n.Membership != null && n.Membership.Status == ClubMembershipStatus.Active && n.Membership.Player.UserId == userId)
                || (n.ClubId != null && n.TakenOffPlayerId != null
                    && !db.ClubMemberships.Any(m => m.ClubId == n.ClubId && m.PlayerId == n.TakenOffPlayerId))
                || (n.League != null && n.PlayerId == null
                    && !ended.Any(l => l.Id == n.LeagueId)
                    // Told as a Stage opens, so any closed since is that one: its games are over.
                    && !db.Stages.Any(s => s.LeagueId == n.LeagueId && s.ClosedAt > n.SentAt)
                    && playing.Any(p => p.LeagueId == n.LeagueId
                        && members.Any(m => m.PlayerId == p.PlayerId && m.ClubId == n.League.ClubId)))
                || (n.League != null && n.PlayerId != null
                    && (managed.Contains(n.League.ClubId) || given.Any(m => m.LeagueId == n.LeagueId))
                    // Of the two requests a Player can make, the one it told of: a later one isn't it.
                    && (db.LeagueJoinRequests.Any(
                            r => r.LeagueId == n.LeagueId && r.PlayerId == n.PlayerId && r.Status == LeagueJoinRequestStatus.Pending
                                && r.RequestedAt <= n.SentAt)
                        || db.WithdrawalRequests.Any(
                            r => r.LeagueId == n.LeagueId && r.PlayerId == n.PlayerId && r.Status == WithdrawalStatus.Pending
                                && r.RequestedAt <= n.SentAt)))
                || (n.League != null && n.PlayerId != null
                    // The answer it told of: one given later isn't it.
                    && db.LeagueJoinRequests.Any(r => r.LeagueId == n.LeagueId && r.PlayerId == n.PlayerId && r.DecidedAt <= n.SentAt
                        // A pair's yes is their partner's news too.
                        && members.Any(m => m.ClubId == n.League.ClubId
                            && (m.PlayerId == r.PlayerId || (r.Status == LeagueJoinRequestStatus.Approved && m.PlayerId == r.PartnerId)))
                        // Told since of a request to withdraw, it's that one's news: waiting, above, or answered, below.
                        && !db.WithdrawalRequests.Any(w => w.LeagueId == n.LeagueId && w.PlayerId == n.PlayerId
                            && w.RequestedAt >= r.DecidedAt && w.RequestedAt <= n.SentAt)
                        && ((r.Status == LeagueJoinRequestStatus.Approved
                                && playing.Any(p => p.LeagueId == n.LeagueId && p.PlayerId == n.PlayerId)
                                // It names the partner they asked with, so both are still in it.
                                && (r.PartnerId == null || playing.Any(p => p.LeagueId == n.LeagueId && p.PlayerId == r.PartnerId))
                                && !ended.Any(l => l.Id == n.LeagueId))
                            || (r.Status == LeagueJoinRequestStatus.Rejected
                                && !db.LeagueParticipants.Any(p => p.LeagueId == n.LeagueId && p.PlayerId == n.PlayerId)))))
                || (n.League != null && n.PlayerId != null
                    && withdrawals.Any(r => r.LeagueId == n.LeagueId && r.PlayerId == n.PlayerId && r.DecidedAt <= n.SentAt
                        && members.Any(m => m.ClubId == n.League.ClubId
                            && db.LeagueParticipants.Any(p => p.TeamId == r.TeamId && p.PlayerId == m.PlayerId))))
                || (n.Invitation != null && n.Invitation.Social.EndedAt == null)
                || gaps.Any(g => g.Id == n.Id)
                || (n.ClubId == null && n.TakenOffPlayerId == null && !n.Opening && weeks.Any(r => r.SocialId == n.SocialId && r.Date == n.WeekDate))
                || (n.Opening && n.Week != null && n.Week.CancelledAt == null && n.Week.Social.EndedAt == null
                    && n.WeekDate >= DateOnly.FromDateTime(TennisDbContext.ClockIn(n.Week.Social.Club.TimeZone, utcNow))
                    && members.Any(m => m.ClubId == n.Week.Social.ClubId
                        && (!n.Week.Social.InvitationOnly
                            || db.SocialInvitations.Any(i => i.SocialId == n.SocialId && i.PlayerId == m.PlayerId))))
                || (n.TakenOffPlayerId != null && n.Week != null && n.Week.Social.EndedAt == null
                    && members.Any(m => m.PlayerId == n.TakenOffPlayerId && m.ClubId == n.Week.Social.ClubId)
                    && !weeks.Any(r => r.SocialId == n.SocialId && r.Date == n.WeekDate && r.PlayerId == n.TakenOffPlayerId))));
    }

    /// <summary>
    /// A User's news that a week is short of players, while it is, for a Social they run: until the week's date is over, in
    /// its Club's time zone. After the draw, while a place is empty; before it, while the list fills fewer courts than it
    /// did, of those the week still has, by the rule of <see cref="SocialPlaces"/>.
    /// </summary>
    private static IQueryable<UserNotification> GapsStanding(TennisDbContext db, Guid userId, IQueryable<Guid> managed, DateTime utcNow)
    {
        var given = SocialRunners.Given(db).Where(m => m.UserId == userId);
        return db.UserNotifications
            .Where(n => n.UserId == userId && n.ClubId != null && n.Week != null
                && n.Week.CancelledAt == null
                && n.Week.Social.EndedAt == null
                && n.WeekDate >= DateOnly.FromDateTime(TennisDbContext.ClockIn(n.Week.Social.Club.TimeZone, utcNow))
                && (managed.Contains(n.Week.Social.ClubId) || given.Any(m => m.SocialId == n.SocialId)))
            .Select(n => new
            {
                Notification = n,
                Drawn = db.SocialDraws.Any(d => d.SocialId == n.SocialId && d.Date == n.WeekDate),
                Empty = db.SocialDrawPlaces.Any(p => p.SocialId == n.SocialId && p.Date == n.WeekDate && p.EntryId == null),
                Singles = n.Week!.Singles ?? n.Week.Social.Singles,
                // No more than the week has now: a court it gave up can't be filled.
                Courts = n.CourtsToFill == null ? null : (int?)Math.Min(
                    n.CourtsToFill.Value, n.Week.CourtIds != null ? n.Week.CourtIds.Count : n.Week.Social.CourtIds.Count),
                Ins = db.SocialReplies.Count(r => r.SocialId == n.SocialId && r.Date == n.WeekDate && r.Answer == SocialAnswer.In),
                Ticks = db.SocialReplies.Count(
                    r => r.SocialId == n.SocialId && r.Date == n.WeekDate && r.Answer == SocialAnswer.In && r.HappyToPlaySingles),
            })
            .Where(g => g.Courts == null
                ? g.Empty
                : !g.Drawn && !(g.Singles == SocialSingles.Only
                    ? g.Ins >= g.Courts * 2
                    : g.Ins >= g.Courts * 4
                        || (g.Singles == SocialSingles.Allowed && g.Ins == (g.Courts * 4) - 2 && g.Ticks >= 2)))
            .Select(g => g.Notification);
    }
}
