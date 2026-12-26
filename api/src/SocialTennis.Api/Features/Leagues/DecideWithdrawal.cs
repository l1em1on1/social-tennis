using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The Team stays whole and in its place until the close, so its past Games keep their names. Its Games with no Score
/// stay on the to-do, and don't cost its opponents the bonus point.
/// </summary>
public static class DecideWithdrawal
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid requestId,
        DecideWithdrawalRequest decision,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        var request = await db.WithdrawalRequests.Include(r => r.Team).SingleOrDefaultAsync(r => r.Id == requestId && r.LeagueId == leagueId, cancellationToken);
        if (request is null)
        {
            return TypedResults.NotFound();
        }

        if (request.Status != WithdrawalStatus.Pending)
        {
            return Refusals.Conflict(RefusalCode.AlreadyDecided, title: "This request has already been decided.");
        }

        if (decision.Accept == true && await Withdrawals.OpenStageWithAsync(db, leagueId, request.TeamId, cancellationToken) is null)
        {
            return StageClose.AlreadyClosed();
        }

        var now = clock.GetUtcNow();
        request.Status = decision.Accept == true ? WithdrawalStatus.Accepted : WithdrawalStatus.Declined;
        request.DecidedAt = now;
        request.DecidedByUserId = user.UserId();
        if (decision.Accept == true)
        {
            request.Team.WithdrawnAt = now;
            // A partner leaving at the close goes with the rest of the Team.
            foreach (var leaving in await db.WithdrawalRequests
                         .Where(r => r.TeamId == request.TeamId && r.Status == WithdrawalStatus.PartnerLeaving)
                         .ToListAsync(cancellationToken))
            {
                leaving.Status = WithdrawalStatus.Accepted;
                leaving.DecidedAt = now;
                leaving.DecidedByUserId = user.UserId();
            }
        }

        await db.SaveChangesAsync(cancellationToken);
        await Withdrawals.DeleteNewsOfRequestsAsync(db, request.TeamId, cancellationToken);
        var teamsHolders = await Withdrawals.TeamsHoldersAsync(db, request.TeamId, user.UserId(), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(new WithdrawalAnswered(request.Id), teamsHolders);
        return TypedResults.NoContent();
    }
}
