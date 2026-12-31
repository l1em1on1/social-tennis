using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The partner doesn't agree in the app: the pair agree beforehand. A Player is in at most one waiting request per
/// League, as asker or partner.
/// </summary>
public static class AskToJoinLeague
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid playerId,
        AskToJoinLeagueRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (request.PartnerId == playerId)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["partnerId"] = ["A partner is another Player."] });
        }

        var userId = user.UserId();

        var named = await db.Players
            .Where(p => (p.Id == playerId || p.Id == request.PartnerId) && p.User != null)
            .Select(p => new { p.Id, p.UserId, p.User!.Email })
            .ToListAsync(cancellationToken);
        if (!named.Any(p => p.Id == playerId && p.UserId == userId))
        {
            return TypedResults.NotFound();
        }

        // The admission locks first, as deleting a User takes them, so neither leaves a request for a Former player.
        // Holding them, the asker is checked again, since their User may have been deleted since.
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await ClubAdmission.TakeEmailLocksAsync(db, named.Select(p => p.Email), cancellationToken);
        await LeagueEntryLock.TakeAsync(db, leagueId, cancellationToken);
        if (!await HeldPlayers.IsHeldByAsync(db, playerId, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var endedLeagues = LeagueEnd.Ended(db);
        var league = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => new { l.ClubId, l.Type, Ended = endedLeagues.Any(e => e.Id == l.Id) })
            .SingleOrDefaultAsync(cancellationToken);
        if (league is null || !await LeagueEntry.IsClubMemberAsync(db, league.ClubId, playerId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (league.Ended)
        {
            return Refusals.Conflict(RefusalCode.LeagueEnded, "The League has ended.");
        }

        if (await LeagueEntry.IsParticipantAsync(db, leagueId, playerId, cancellationToken))
        {
            return Refusals.Conflict(RefusalCode.AlreadyInLeague, "The Player is already in the League.");
        }

        if (await db.LeagueJoinRequests.AnyAsync(r => r.LeagueId == leagueId && r.PlayerId == playerId, cancellationToken))
        {
            return Refusals.Conflict(RefusalCode.AlreadyAsked, "The Player has already asked to join.");
        }

        if (await LeagueEntry.IsInWaitingRequestAsync(db, leagueId, playerId, cancellationToken))
        {
            return Refusals.Conflict(RefusalCode.NamedAsPartner, "Another Player's request names this Player as partner.");
        }

        if (request.PartnerId is { } partnerId)
        {
            if (!LeagueFormat.Of(league.Type).HasPartners)
            {
                return LeagueTeams.NotDoubles();
            }

            if (!await LeagueEntry.IsClubMemberAsync(db, league.ClubId, partnerId, cancellationToken))
            {
                return TypedResults.NotFound();
            }

            if (await db.LeagueParticipants.AnyAsync(
                p => p.LeagueId == leagueId && p.PlayerId == partnerId && p.TeamId != null, cancellationToken))
            {
                return Refusals.Conflict(RefusalCode.PartnerInATeam, "The partner is in a Team of the League.");
            }

            if (await LeagueEntry.IsInWaitingRequestAsync(db, leagueId, partnerId, cancellationToken))
            {
                return Refusals.Conflict(RefusalCode.PartnerInARequest, "The partner is in another request to join.");
            }
        }

        db.LeagueJoinRequests.Add(new LeagueJoinRequest
        {
            LeagueId = leagueId,
            PlayerId = playerId,
            PartnerId = request.PartnerId,
            Status = LeagueJoinRequestStatus.Pending,
            RequestedAt = clock.GetUtcNow(),
        });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(new LeagueRequestWaiting(leagueId, playerId), NotificationAudience.LeagueRunnersOf(leagueId, league.ClubId, userId));
        return TypedResults.NoContent();
    }
}
