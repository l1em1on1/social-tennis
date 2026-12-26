using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// One waits per Team, so in doubles either partner may ask, not both. One declined before may ask again.
/// </summary>
public static class AskToWithdraw
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        if (await LeaguePlayers.ActingAs(db, leagueId, playerId, user.UserId())
                .Where(p => p.TeamId != null)
                .Select(p => new { Id = p.TeamId!.Value, Withdrawn = p.Team!.WithdrawnAt != null, p.League.ClubId })
                .SingleOrDefaultAsync(cancellationToken) is not { } team)
        {
            return TypedResults.NotFound();
        }

        if (team.Withdrawn)
        {
            return Withdrawals.AlreadyWithdrawn();
        }

        if (await Withdrawals.OpenStageWithAsync(db, leagueId, team.Id, cancellationToken) is null)
        {
            return Withdrawals.NotOnTheLadder();
        }

        if (await db.WithdrawalRequests.AnyAsync(r => r.TeamId == team.Id && r.Status == WithdrawalStatus.Pending, cancellationToken))
        {
            return Refusals.Conflict(
                RefusalCode.AlreadyAsked,
                title: "A request to withdraw this Team is already waiting on the Manager.");
        }

        db.WithdrawalRequests.Add(new WithdrawalRequest
        {
            Id = Guid.NewGuid(),
            LeagueId = leagueId,
            TeamId = team.Id,
            PlayerId = playerId,
            RequestedAt = clock.GetUtcNow(),
            Status = WithdrawalStatus.Pending,
        });
        await Withdrawals.DeleteNewsOfRequestsAsync(db, team.Id, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(new LeagueRequestWaiting(leagueId, playerId), NotificationAudience.LeagueRunnersOf(leagueId, team.ClubId, user.UserId()));
        return TypedResults.NoContent();
    }
}
