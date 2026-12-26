using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>What the withdrawal endpoints share.</summary>
internal static class Withdrawals
{
    /// <summary>
    /// The League's current Stage, if it is open and <paramref name="teamId"/> has a place on it;
    /// null otherwise (not started, ended, or the Team is off the ladder).
    /// </summary>
    public static Task<Guid?> OpenStageWithAsync(TennisDbContext db, Guid leagueId, Guid teamId, CancellationToken cancellationToken) =>
        db.Stages
            .Where(s => s.LeagueId == leagueId && s.ClosedAt == null
                && !db.Stages.Any(n => n.LeagueId == leagueId && n.Number > s.Number)
                && s.Places.Any(p => p.TeamId == teamId))
            .Select(s => (Guid?)s.Id)
            .FirstOrDefaultAsync(cancellationToken);

    public static IQueryable<WithdrawalRequest> RequestsOfCurrentPair(TennisDbContext db) =>
        db.WithdrawalRequests.Where(r => r.Team.PartnerSwappedAt == null || r.RequestedAt > r.Team.PartnerSwappedAt);

    public static IQueryable<WithdrawalRequest> AnswersStillTrue(TennisDbContext db)
    {
        var ended = LeagueEnd.Ended(db);
        return RequestsOfCurrentPair(db).Where(r =>
            ((r.Status == WithdrawalStatus.Accepted && r.Team.WithdrawnAt != null)
                || (r.Status == WithdrawalStatus.Declined && r.Team.WithdrawnAt == null))
            && !db.WithdrawalRequests.Any(later => later.TeamId == r.TeamId && later.RequestedAt > r.RequestedAt)
            && !ended.Any(l => l.Id == r.LeagueId));
    }

    /// <summary>
    /// Call it before a cancelled request is deleted, and tell of the change after the commit. Only the current pair's: news
    /// of a Player swapped out may be of a new request to join.
    /// </summary>
    public static async Task DeleteNewsOfRequestsAsync(TennisDbContext db, Guid teamId, CancellationToken cancellationToken)
    {
        var requests = RequestsOfCurrentPair(db);
        await db.UserNotifications
            .Where(n => n.PlayerId != null && requests.Any(r => r.TeamId == teamId
                && r.LeagueId == n.LeagueId && r.PlayerId == n.PlayerId && r.RequestedAt <= n.SentAt))
            .ExecuteDeleteAsync(cancellationToken);
    }

    public static async Task<NotificationAudience> TeamsHoldersAsync(
        TennisDbContext db, Guid teamId, Guid answeredBy, CancellationToken cancellationToken)
    {
        var team = await db.Teams
            .Where(t => t.Id == teamId)
            .Select(t => new { t.League.ClubId, PlayerIds = t.Members.Select(m => m.PlayerId).ToList() })
            .SingleAsync(cancellationToken);
        return NotificationAudience.HoldersOf(team.PlayerIds, team.ClubId, answeredBy);
    }

    public static ProblemHttpResult NotOnTheLadder() =>
        Refusals.Conflict(
            RefusalCode.NotOnTheLadder,
            title: "Only a Team on the ladder of a running League withdraws.",
            detail: "Before the start, or off the ladder, the Manager removes a Player instead.");

    public static ProblemHttpResult AlreadyWithdrawn() =>
        Refusals.Conflict(RefusalCode.AlreadyWithdrawn, title: "This Team has already withdrawn.");
}
