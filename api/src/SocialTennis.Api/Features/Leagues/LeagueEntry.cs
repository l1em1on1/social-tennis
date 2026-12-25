using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The rules for getting into a League, shared by asking, approving, rejecting,
/// taking a request back and a Manager's add.
/// </summary>
internal static class LeagueEntry
{
    /// <summary>Only a member of the League's Club can be in it: a pending membership doesn't count.</summary>
    public static Task<bool> IsClubMemberAsync(
        TennisDbContext db, Guid clubId, Guid playerId, CancellationToken cancellationToken) =>
        ClubMembers.Active(db).AnyAsync(m => m.ClubId == clubId && m.PlayerId == playerId, cancellationToken);

    public static Task<bool> IsParticipantAsync(
        TennisDbContext db, Guid leagueId, Guid playerId, CancellationToken cancellationToken) =>
        db.LeagueParticipants.AnyAsync(p => p.LeagueId == leagueId && p.PlayerId == playerId, cancellationToken);

    /// <summary>
    /// Whether a Player is in a request still waiting for a Manager, as the one
    /// asking or as the partner named. A Player is in at most one: asking,
    /// and being named, are refused while they are in another.
    /// </summary>
    public static Task<bool> IsInWaitingRequestAsync(
        TennisDbContext db, Guid leagueId, Guid playerId, CancellationToken cancellationToken) =>
        db.LeagueJoinRequests.AnyAsync(
            r => r.LeagueId == leagueId
                && r.Status == LeagueJoinRequestStatus.Pending
                && (r.PlayerId == playerId || r.PartnerId == playerId),
            cancellationToken);

    /// <summary>
    /// Approves a waiting request: the Player joins, with the request time as
    /// their join time; with a partner named, both join as a Team.
    /// Approving and a Manager's add of the Player who asked both come here.
    /// Null when done; otherwise the 409 to return, with nothing changed.
    /// </summary>
    /// <remarks>
    /// Both must still be Club members: either may have left since asking. A
    /// partner the Manager has already added, unpaired, is paired; one already
    /// in a Team is a 409.
    /// </remarks>
    public static async Task<Microsoft.AspNetCore.Http.HttpResults.ProblemHttpResult?> ApproveAsync(
        TennisDbContext db, League league, LeagueJoinRequest request, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (!await IsClubMemberAsync(db, league.ClubId, request.PlayerId, cancellationToken))
        {
            return NotAClubMember();
        }

        if (request.PartnerId is { } partnerId)
        {
            if (!await IsClubMemberAsync(db, league.ClubId, partnerId, cancellationToken))
            {
                return Refusals.Conflict(
                    RefusalCode.PartnerNotAClubMember,
                    title: "The partner this Player named isn't a member of the League's Club.",
                    detail: "They may have left the Club since. The Player who asked can take the request back and ask with someone else. Rejecting it stops them asking again, though a Manager can still add them.");
            }

            if (await LeagueTeams.EnterAsPairAsync(
                db, league, request.PlayerId, partnerId, request.RequestedAt, now, cancellationToken) is { } problem)
            {
                return problem;
            }
        }
        else if (!await IsParticipantAsync(db, league.Id, request.PlayerId, cancellationToken))
        {
            LeagueTeams.AddParticipant(db, league, request.PlayerId, request.RequestedAt, now);
        }

        request.Status = LeagueJoinRequestStatus.Approved;
        request.DecidedAt = now;
        return null;
    }

    /// <summary>The Players a request lets in once it's approved: whoever asked, and any partner they named.</summary>
    public static Guid[] LetIn(LeagueJoinRequest request) =>
        request.PartnerId is { } partnerId ? [request.PlayerId, partnerId] : [request.PlayerId];

    /// <summary>
    /// Takes a participant out of a League before they play: their Team
    /// goes with them (<see cref="LeagueTeams.RemoveParticipantAsync"/>), and so
    /// does what <see cref="ForgetEntryAsync"/> says. False if they weren't in the League.
    /// </summary>
    public static async Task<bool> RemoveAsync(
        TennisDbContext db, Guid leagueId, Guid playerId, CancellationToken cancellationToken)
    {
        if (!await LeagueTeams.RemoveParticipantAsync(db, leagueId, playerId, cancellationToken))
        {
            return false;
        }

        await ForgetEntryAsync(db, leagueId, playerId, cancellationToken);
        return true;
    }

    /// <summary>
    /// For a Player leaving a League: their approved Join Request goes, so they may ask again. A rejected one stays, so what
    /// was told of either goes too, or that old no would show again.
    /// </summary>
    public static async Task ForgetEntryAsync(
        TennisDbContext db, Guid leagueId, Guid playerId, CancellationToken cancellationToken)
    {
        await db.LeagueJoinRequests
            .Where(r => r.LeagueId == leagueId && r.PlayerId == playerId && r.Status == LeagueJoinRequestStatus.Approved)
            .ExecuteDeleteAsync(cancellationToken);
        await db.UserNotifications
            .Where(n => n.LeagueId == leagueId && n.PlayerId == playerId)
            .ExecuteDeleteAsync(cancellationToken);
    }

    public static Microsoft.AspNetCore.Http.HttpResults.ProblemHttpResult NotAClubMember() =>
        Refusals.Conflict(
            RefusalCode.NotAClubMember,
            title: "This Player isn't a member of the League's Club.",
            detail: "Only members of the Club can be in its Leagues. Approve their Club membership first.");
}
