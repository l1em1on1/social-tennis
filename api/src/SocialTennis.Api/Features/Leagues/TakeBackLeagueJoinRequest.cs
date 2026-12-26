using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// By the Player who asked, or the partner it names. Deleted, so both are free to ask. A partner can't be told from
/// anyone else once it's gone, so theirs is a 404 then.
/// </summary>
public static class TakeBackLeagueJoinRequest
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        if (await db.LeagueJoinRequests
                .Where(r => r.LeagueId == leagueId
                    && r.PlayerId == playerId
                    && (r.Player.UserId == userId || (r.Partner != null && r.Partner.UserId == userId)))
                .SingleOrDefaultAsync(cancellationToken) is not { } joinRequest)
        {
            var mayAsk = await ClubMembers.Active(db).AnyAsync(
                m => m.PlayerId == playerId && m.Player.UserId == userId && db.Leagues.Any(l => l.Id == leagueId && l.ClubId == m.ClubId),
                cancellationToken);
            return mayAsk ? TypedResults.NoContent() : TypedResults.NotFound();
        }

        if (joinRequest.Status != LeagueJoinRequestStatus.Pending)
        {
            return Refusals.Conflict(
                RefusalCode.JoinRequestDecided,
                title: "A Manager has already decided this request.");
        }

        db.LeagueJoinRequests.Remove(joinRequest);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
