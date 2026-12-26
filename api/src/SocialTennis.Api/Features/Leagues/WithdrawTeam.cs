using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The League's Manager withdraws a Team directly, without a request,
/// as accepting one would. A request already waiting for
/// it is accepted, and its Players told; otherwise an accepted one is recorded that nobody asked
/// for, so the Players see what happened.
/// Nobody is told then, nor when a partner was to leave at the close: that request had its answer (<see cref="PartnerLeavesAtClose"/>).
/// </summary>
/// <remarks>
/// Managers only, by the routing table's policy. No such Team in the League: 404. Off the running ladder:
/// 409 <c>not-on-the-ladder</c>. Already withdrawn: 409 <c>already-withdrawn</c>.
/// </remarks>
public static class WithdrawTeam
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid teamId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        var team = await db.Teams.SingleOrDefaultAsync(t => t.Id == teamId && t.LeagueId == leagueId, cancellationToken);
        if (team is null)
        {
            return TypedResults.NotFound();
        }

        if (team.WithdrawnAt is not null)
        {
            return Withdrawals.AlreadyWithdrawn();
        }

        if (await Withdrawals.OpenStageWithAsync(db, leagueId, teamId, cancellationToken) is null)
        {
            return Withdrawals.NotOnTheLadder();
        }

        var now = clock.GetUtcNow();
        // A request waiting, or a partner leaving at the close, is accepted: the whole Team goes.
        var open = await db.WithdrawalRequests
            .Where(r => r.TeamId == teamId && (r.Status == WithdrawalStatus.Pending || r.Status == WithdrawalStatus.PartnerLeaving))
            .ToListAsync(cancellationToken);
        var asked = open.SingleOrDefault(r => r.Status == WithdrawalStatus.Pending);
        if (open.Count == 0)
        {
            var created = new WithdrawalRequest { Id = Guid.NewGuid(), LeagueId = leagueId, TeamId = teamId, RequestedAt = now };
            db.WithdrawalRequests.Add(created);
            open.Add(created);
        }

        foreach (var request in open)
        {
            request.Status = WithdrawalStatus.Accepted;
            request.DecidedAt = now;
            request.DecidedByUserId = user.UserId();
        }
        team.WithdrawnAt = now;
        await db.SaveChangesAsync(cancellationToken);
        await Withdrawals.DeleteNewsOfRequestsAsync(db, teamId, cancellationToken);
        var teamsHolders = await Withdrawals.TeamsHoldersAsync(db, teamId, user.UserId(), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        if (asked is not null)
        {
            notifier.Raise(new WithdrawalAnswered(asked.Id), teamsHolders);
        }

        return TypedResults.NoContent();
    }
}
