using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Approves a request still pending: they keep the earlier request time as their join time, and the partner it names
/// comes in with them. One named as someone's partner is added alone, unpaired: approving that request later pairs
/// them.
/// </summary>
public static class AddLeagueParticipant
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
        // The Player's admission lock first, as deleting their User takes it: an add made while they're being deleted
        // waits, then finds them in no Club.
        var email = await db.Players
            .Where(p => p.Id == playerId && p.User != null)
            .Select(p => p.User!.Email)
            .SingleOrDefaultAsync(cancellationToken);
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (email is not null)
        {
            await ClubAdmission.TakeEmailLockAsync(db, email, cancellationToken);
        }

        await LeagueEntryLock.TakeAsync(db, leagueId, cancellationToken);
        var league = await db.Leagues.SingleOrDefaultAsync(l => l.Id == leagueId, cancellationToken);
        if (league is null || !await db.Players.AnyAsync(p => p.Id == playerId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (await LeagueEntry.IsParticipantAsync(db, leagueId, playerId, cancellationToken))
        {
            return TypedResults.NoContent();
        }

        if (!await LeagueEntry.IsClubMemberAsync(db, league.ClubId, playerId, cancellationToken))
        {
            return LeagueEntry.NotAClubMember();
        }

        var now = clock.GetUtcNow();
        var pending = await db.LeagueJoinRequests.SingleOrDefaultAsync(
            r => r.LeagueId == leagueId && r.PlayerId == playerId && r.Status == LeagueJoinRequestStatus.Pending,
            cancellationToken);
        if (pending is null)
        {
            LeagueTeams.AddParticipant(db, league, playerId, now, now);
        }
        else if (await LeagueEntry.ApproveAsync(db, league, pending, now, cancellationToken) is { } problem)
        {
            return problem;
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        if (pending is not null)
        {
            notifier.Raise(
                new LeagueJoinAnswered(leagueId, playerId),
                NotificationAudience.HoldersOf(LeagueEntry.PlayersLetInBy(pending), league.ClubId, user.UserId(), asManager: true));
        }

        return TypedResults.NoContent();
    }
}
