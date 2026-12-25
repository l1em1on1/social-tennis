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
/// One of the signed-in User's Players asks to join a League at a Club it is a
/// member of, alone or, in a doubles League, naming a partner. The request
/// waits for a Manager; approving it puts a pair in as a Team.
/// </summary>
/// <remarks>
/// A League at a Club the Player isn't in is a 404, as if it weren't there
/// (ADR-0017), and so is a partner who isn't a member of it. A League that has
/// ended is a 409: its last close deleted the requests still waiting.
/// Asking twice is a 409, whatever became of the first request: a rejected
/// Player can't ask again, though a Manager can still add them.
/// <para>
/// The partner doesn't agree in the app; the pair agree beforehand.
/// They may be held by the same User. A Player is in at most one
/// waiting request per League, as asker or partner: one already named can't
/// ask, and can't be named again, until that request is decided or taken back.
/// A partner already in the League without a partner is fine; one in a Team
/// is a 409.
/// </para>
/// </remarks>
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

        // The asker's and the partner's admission locks first, as deleting a User
        // takes them, then the League's: a deletion and this request run one after
        // the other, so neither leaves a request for a Former player. Holding them,
        // the asker is checked again, since their User may have been deleted since.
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
            return Refusals.Conflict(
                RefusalCode.LeagueEnded,
                title: "This League has ended.",
                detail: "There's nothing left to join.");
        }

        if (await LeagueEntry.IsParticipantAsync(db, leagueId, playerId, cancellationToken))
        {
            return Refusals.Conflict(
                RefusalCode.AlreadyInLeague,
                title: "This Player is already in the League.");
        }

        if (await db.LeagueJoinRequests.AnyAsync(r => r.LeagueId == leagueId && r.PlayerId == playerId, cancellationToken))
        {
            return Refusals.Conflict(
                RefusalCode.AlreadyAsked,
                title: "This Player has already asked to join the League.",
                detail: "A Player asks once. A Manager can still add them directly.");
        }

        if (await LeagueEntry.IsInWaitingRequestAsync(db, leagueId, playerId, cancellationToken))
        {
            return Refusals.Conflict(
                RefusalCode.NamedAsPartner,
                title: "Another Player has asked to join with this Player.",
                detail: "Take that request back first to ask yourself.");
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
                return Refusals.Conflict(
                    RefusalCode.PartnerInATeam,
                    title: "That partner already has a partner in this League.");
            }

            if (await LeagueEntry.IsInWaitingRequestAsync(db, leagueId, partnerId, cancellationToken))
            {
                return Refusals.Conflict(
                    RefusalCode.PartnerInARequest,
                    title: "That partner is already in a request to join this League.",
                    detail: "They asked themselves, or someone else named them. It has to be decided or taken back first.");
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
