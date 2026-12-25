using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Manager approves a Player's request to join. The Player's User is then in
/// the Club, so their other requests still waiting there are approved with it:
/// a User in a Club brings all their Players. Approving a member again changes
/// nothing.
/// </summary>
public static class ApproveClubMember
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        CancellationToken cancellationToken)
    {
        var holder = await db.Players
            .Where(p => p.Id == playerId && p.User != null)
            .Select(p => new { UserId = p.UserId!.Value, p.User!.Email })
            .SingleOrDefaultAsync(cancellationToken);
        // None, or a Former player, held by nobody: not a request to approve.
        if (holder is null)
        {
            return TypedResults.NotFound();
        }

        // Serialized with that User asking, adding a Player and being invited.
        await using var transaction = await ClubAdmission.LockEmailAsync(db, holder.Email, cancellationToken);

        var waited = await db.ClubMemberships.AnyAsync(
            m => m.ClubId == clubId && m.PlayerId == playerId && m.Status == ClubMembershipStatus.Pending, cancellationToken);

        // Conditional updates: a request withdrawn (or a member removed) at the
        // same moment is a 404 or skipped, not a concurrency failure.
        var approved = await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.PlayerId == playerId)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.Status, ClubMembershipStatus.Active), cancellationToken);
        if (approved > 0)
        {
            await ClubAdmission.ApproveWaitingAsync(db, holder.UserId, clubId, cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        if (waited && approved > 0)
        {
            notifier.Raise(new ClubJoinAnswered(clubId, playerId, LetIn: true), NotificationAudience.HoldersOf([playerId], clubId, user.UserId()));
        }

        return approved == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
