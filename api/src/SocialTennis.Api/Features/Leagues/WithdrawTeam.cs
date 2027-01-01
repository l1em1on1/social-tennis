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
/// With no request waiting, an accepted one is kept that nobody asked for, so the Players see what happened.
/// </summary>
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
        // A partner leaving at the close had their answer already, so only a request still waiting is answered.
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
        await Withdrawals.TakeBackNewsOfRequestsAsync(db, teamId, cancellationToken);
        var teamsHolders = await Withdrawals.TeamsHoldersAsync(db, teamId, user.UserId(), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        if (asked is not null)
        {
            notifier.Raise(new WithdrawalAnswered(asked.Id), teamsHolders);
        }

        return TypedResults.NoContent();
    }
}
