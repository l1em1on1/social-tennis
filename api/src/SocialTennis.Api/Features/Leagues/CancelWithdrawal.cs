using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Player takes back their Team's withdrawal request while it waits:
/// it goes, as if never asked. Either partner may, in doubles. None waiting for their Team changes nothing. A Player
/// the User doesn't hold, or one not in the League or no longer in its Club: 404.
/// </summary>
public static class CancelWithdrawal
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid leagueId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var asPlayer = LeaguePlayers.ActingAs(db, leagueId, playerId, user.UserId());
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        if (!await asPlayer.AnyAsync(cancellationToken))
        {
            return TypedResults.NotFound();
        }

        // One waits per Team at most.
        var waiting = db.WithdrawalRequests
            .Where(r => r.LeagueId == leagueId && r.Status == WithdrawalStatus.Pending && asPlayer.Any(p => p.TeamId == r.TeamId));
        if (await waiting.Select(r => (Guid?)r.TeamId).SingleOrDefaultAsync(cancellationToken) is { } teamId)
        {
            await Withdrawals.TakeBackNewsAsync(db, teamId, cancellationToken);
            await waiting.ExecuteDeleteAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
