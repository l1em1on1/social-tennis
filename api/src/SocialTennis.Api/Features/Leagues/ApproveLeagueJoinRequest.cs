using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Manager approves a Player's request to join a League. The Player becomes
/// a participant, with the request time as their join time, and with a Team of
/// one in a singles League (<see cref="LeagueTeams"/>). A request naming a
/// partner puts both in as a Team (<see cref="LeagueEntry.ApproveAsync"/>).
/// Approving again changes nothing; approving a rejected request is a 409.
/// </summary>
public static class ApproveLeagueJoinRequest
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
        var joinRequest = await db.LeagueJoinRequests
            .Include(r => r.League)
            .SingleOrDefaultAsync(r => r.LeagueId == leagueId && r.PlayerId == playerId, cancellationToken);
        if (joinRequest is null)
        {
            return TypedResults.NotFound();
        }

        switch (joinRequest.Status)
        {
            case LeagueJoinRequestStatus.Approved:
                return TypedResults.NoContent();
            case LeagueJoinRequestStatus.Rejected:
                return Refusals.Conflict(
                    RefusalCode.JoinRequestDecided,
                    title: "This request was already rejected.",
                    detail: "To let the Player in after all, add them to the League directly.");
        }

        // Either of a pair may have left the Club, or been removed, since asking.
        if (await LeagueEntry.ApproveAsync(db, joinRequest.League, joinRequest, clock.GetUtcNow(), cancellationToken) is { } problem)
        {
            return problem;
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(
            new LeagueJoinAnswered(leagueId, playerId),
            NotificationAudience.HoldersOf(LeagueEntry.PlayersLetInBy(joinRequest), joinRequest.League.ClubId, user.UserId()));
        return TypedResults.NoContent();
    }
}
