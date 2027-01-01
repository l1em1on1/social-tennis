using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Notifications;

internal static class NotificationInbox
{
    /// <summary>
    /// Decided as they're read, so what changes a Game or ends a Social needn't know of Notifications. A new
    /// <see cref="NotificationSubject"/> needs its rule here to be seen.
    /// News this can't tell is out of date is taken back (<see cref="TakeBackAsync"/>) by what changes it: <see cref="ArrangeGame"/>,
    /// <see cref="GameScores.ChangeAsync"/>, <see cref="ScoreConfirmations.TakeBackNewsAsync"/>,
    /// <see cref="ScoreConfirmations.TakeBackNewsOfStageAsync"/>, <see cref="Substitutions.TakeBackNewsAsync"/>,
    /// <see cref="Features.Socials.WeekNews.TakeBackAsync"/>, <see cref="Features.Coaching.CoachingCancellation"/>,
    /// <see cref="Features.Socials.WeekTimes"/>,
    /// <see cref="Features.Socials.DrawnPlaces"/>, <see cref="Features.Socials.SocialList.AnswerAsync"/>,
    /// <see cref="LeagueEntry.ForgetEntryAsync"/> and <see cref="Withdrawals.TakeBackNewsOfRequestsAsync"/>.
    /// <see cref="ClubMembers.RemoveAsync"/> deletes an old no from the Club instead: past news would still show it to
    /// someone let in since, and then removed.
    /// </summary>
    public static IQueryable<UserNotification> Of(TennisDbContext db, ClaimsPrincipal user, TimeProvider clock)
    {
        var userId = user.UserId();
        var isAdmin = user.IsInRole(SessionRoles.Admin);
        var managed = ClubManagers.ManagedBy(db, userId);
        var given = LeagueRunners.Given(db).Where(m => m.UserId == userId);
        var utcNow = clock.GetUtcNow().UtcDateTime;
        var gaps = GapsStillToFill(db, userId, managed, utcNow);
        var standing = GameNews.PlayedOrStillToPlay(db);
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
        return db.UserNotifications.Where(n => n.UserId == userId && !n.TakenBack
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
                || (n.CoachingWeek != null && n.CoachingWeek.Replies.Any(r => r.Answer != SocialAnswer.Out && r.Membership.Player.UserId == userId))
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
    /// What was sent lately, whether or not it still holds (<see cref="Of"/>): what doesn't is shown as past. What a manager
    /// was told is theirs only while they run it, and the rest is a member's only while they're in the Club, but for a
    /// Club's no, which goes to someone who isn't. The answer to a League request is past only for the Player who asked:
    /// nothing kept says who their partner was.
    /// </summary>
    public static IQueryable<UserNotification> RecentOf(TennisDbContext db, ClaimsPrincipal user, TimeProvider clock)
    {
        var userId = user.UserId();
        var isAdmin = user.IsInRole(SessionRoles.Admin);
        var since = clock.GetUtcNow().AddDays(-UserNotification.DaysShownPast);
        var managed = ClubManagers.ManagedBy(db, userId);
        var leagues = LeagueRunners.Given(db).Where(m => m.UserId == userId);
        var socials = SocialRunners.Given(db).Where(m => m.UserId == userId);
        var members = ClubMembers.Active(db).Where(m => m.Player.UserId == userId);
        return db.UserNotifications.Where(n => n.UserId == userId && n.SentAt >= since
            && ((n.Game != null && members.Any(m => m.ClubId == n.Game.Stage.League.ClubId))
                || (n.SocialId != null && n.ClubId == null
                    && db.Socials.Any(s => s.Id == n.SocialId && members.Any(m => m.ClubId == s.ClubId)))
                || (n.SocialId != null && n.ClubId != null
                    && (managed.Contains(n.ClubId.Value) || socials.Any(m => m.SocialId == n.SocialId)))
                || (n.CoachingWeek != null && members.Any(m => m.ClubId == n.CoachingWeek.Session.ClubId))
                || (n.League != null
                    && (members.Any(m => m.ClubId == n.League.ClubId && (n.PlayerId == null || m.PlayerId == n.PlayerId))
                        || (n.PlayerId != null && (managed.Contains(n.League.ClubId) || leagues.Any(m => m.LeagueId == n.LeagueId)))))
                || (n.Membership != null
                    && (isAdmin || managed.Contains(n.Membership.ClubId) || members.Any(m => m.ClubId == n.ClubId && m.PlayerId == n.PlayerId)))
                || (n.SocialId == null && n.TakenOffPlayerId != null)));
    }

    public static Task<int> TakeBackAsync(this IQueryable<UserNotification> untrue, CancellationToken cancellationToken) =>
        untrue.ExecuteUpdateAsync(set => set.SetProperty(n => n.TakenBack, true), cancellationToken);

    /// <summary>
    /// After the draw, while a place is empty; before it, while the list fills fewer courts than it did, by the rule of
    /// <see cref="SocialPlaces"/>.
    /// </summary>
    private static IQueryable<UserNotification> GapsStillToFill(TennisDbContext db, Guid userId, IQueryable<Guid> managed, DateTime utcNow)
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
