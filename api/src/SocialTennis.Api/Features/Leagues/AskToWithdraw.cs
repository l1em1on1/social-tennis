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
/// A Player asks to withdraw their Team from a running League. Nothing
/// changes until the Manager accepts; the Player can cancel it while it waits.
/// One waits per Team: in doubles either partner may ask, not both.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item>A Player the signed-in User doesn't hold, one not in the League, or one no longer in its Club: 404. The
/// Club's managers withdraw the Team of a Player who has gone.</item>
/// <item>Not on the running ladder (not started, ended, or left off): 409 <c>not-on-the-ladder</c>; the Manager removes them instead.</item>
/// <item>Already withdrawn: 409 <c>already-withdrawn</c>. A request already waiting for the Team: 409 <c>already-asked</c>.</item>
/// </list>
/// A Player asked to leave before and was declined may ask again.
/// </remarks>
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
