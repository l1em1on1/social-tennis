using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// Asking needs the link's current code, so turning it off or resetting it stops new requests. A User already in the
/// Club, or invited, is let in at once: a User's Players aren't guarded against each other.
/// </summary>
public static class JoinClub
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid playerId,
        JoinClubRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var linked = await db.Clubs.Where(c => c.JoinCode == request.Code).Select(c => (Guid?)c.Id).SingleOrDefaultAsync(cancellationToken);
        if (linked is not { } clubId)
        {
            return TypedResults.NotFound();
        }

        // Serialized with invites for this email, with a second press, and with
        // deleting this User, so the Player is checked once it holds.
        var email = EmailAddress.Normalize(user.FindFirstValue(ClaimTypes.Email)!);
        await using var transaction = await ClubAdmission.LockEmailAsync(db, email, cancellationToken);
        if (!await HeldPlayers.IsHeldByAsync(db, playerId, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var membership = await db.ClubMemberships
            .SingleOrDefaultAsync(m => m.ClubId == clubId && m.PlayerId == playerId, cancellationToken);
        var waits = false;
        if (membership is null || membership.Status == ClubMembershipStatus.Pending)
        {
            var invited = await ClubAdmission.UseUpInvitesAsync(db, email, clubId, cancellationToken) > 0;
            var userIsIn = await ClubMembers.HasPlayerAsync(db, clubId, userId, cancellationToken);
            if (membership is null)
            {
                waits = !invited && !userIsIn;
                db.ClubMemberships.Add(ClubAdmission.Membership(
                    clubId,
                    playerId,
                    waits ? ClubMembershipStatus.Pending : ClubMembershipStatus.Active,
                    clock.GetUtcNow()));
            }
            else if (invited || userIsIn)
            {
                // Asked before the User was in: asking again lets it in now.
                membership.Status = ClubMembershipStatus.Active;
            }

            await db.SaveChangesAsync(cancellationToken);

            // Let in by an invite: the User is in now, so their other waiting requests here go too.
            if (invited)
            {
                await ClubAdmission.ApproveWaitingAsync(db, userId, clubId, cancellationToken);
            }
        }

        await transaction.CommitAsync(cancellationToken);
        if (waits)
        {
            notifier.Raise(new ApprovalWaiting(clubId, playerId), NotificationAudience.ManagersOf(clubId, userId));
        }

        return TypedResults.NoContent();
    }
}
