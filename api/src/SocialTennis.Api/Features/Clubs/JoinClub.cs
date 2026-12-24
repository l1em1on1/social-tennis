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
/// One of the signed-in User's Players asks to join a Club, through its join
/// link: asking needs the link's current code, so a Manager
/// turning the link off or resetting it stops new requests. The request waits
/// for a Manager's approval, unless the User is already in the Club (holds an
/// approved member of it) or a Manager has invited their email: then the
/// Player is a member at once, and the invite is used up. The app is
/// informal, so a User's Players aren't guarded against each other. A PUT, so
/// asking twice is the same as asking once, and never undoes an approval;
/// asking again after the User got in lets a waiting request in. One that waits
/// tells those who can answer it (<see cref="ApprovalWaiting"/>). A link that's
/// off, was reset, or never existed is a 404, as is another User's Player.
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
