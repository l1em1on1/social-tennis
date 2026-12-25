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

    /// <summary>The Teams' requests to withdraw, but those from before a new partner came in: they're the old pair's.</summary>
    public static IQueryable<WithdrawalRequest> OfCurrentPair(TennisDbContext db) =>
        db.WithdrawalRequests.Where(r => r.Team.PartnerSwappedAt == null || r.RequestedAt > r.Team.PartnerSwappedAt);

    /// <summary>
    /// The answers to a request to withdraw that still stand: a yes while the Team is out, and a no while it's in, both
    /// until the League ends, the Team changes partner or there's a later request about it, waiting or settled.
    /// </summary>
    public static IQueryable<WithdrawalRequest> AnswersStanding(TennisDbContext db)
    {
        var ended = LeagueEnd.Ended(db);
        return OfCurrentPair(db).Where(r =>
            ((r.Status == WithdrawalStatus.Accepted && r.Team.WithdrawnAt != null)
                || (r.Status == WithdrawalStatus.Declined && r.Team.WithdrawnAt == null))
            && !db.WithdrawalRequests.Any(later => later.TeamId == r.TeamId && later.RequestedAt > r.RequestedAt)
            && !ended.Any(l => l.Id == r.LeagueId));
    }

    /// <summary>
    /// Takes back what anyone was told of the Team's requests to withdraw: that one waits, or its answer. Call it in the
    /// transaction that makes, answers or cancels one, before a cancelled one is deleted, and tell of the change after the
    /// commit. Only the current pair's: a Player swapped out may have asked to join again, which is news of them too. All of it is kept as news of the asker
    /// (<see cref="NotificationSubject.LeagueEntry"/>), so a partner who runs the League could go on seeing that it waits, and
    /// an old no would show again once a later request is cancelled.
    /// </summary>
    public static async Task TakeBackNewsAsync(TennisDbContext db, Guid teamId, CancellationToken cancellationToken)
    {
        var requests = OfCurrentPair(db);
        await db.UserNotifications
            .Where(n => requests.Any(r => r.TeamId == teamId
                && r.LeagueId == n.LeagueId && r.PlayerId == n.PlayerId && r.RequestedAt <= n.SentAt))
            .ExecuteDeleteAsync(cancellationToken);
    }

    /// <summary>Who hears the answer to a Team's request to withdraw: the Users holding its Players, but the one who gave it.</summary>
    public static async Task<NotificationAudience> AskersAsync(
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
