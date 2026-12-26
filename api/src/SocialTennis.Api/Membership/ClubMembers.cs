using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Membership;

internal static class ClubMembers
{
    /// <summary>Approved, not just asking.</summary>
    public static IQueryable<ClubMembership> Active(TennisDbContext db) =>
        db.ClubMemberships.Where(m => m.Status == ClubMembershipStatus.Active);

    /// <summary>
    /// Members, and the unclaimed Players (<see cref="ClubMembershipStatus.Unclaimed"/>), who are in it for nothing
    /// else.
    /// </summary>
    public static IQueryable<ClubMembership> Rated(TennisDbContext db) =>
        db.ClubMemberships.Where(m => m.Status == ClubMembershipStatus.Active || m.Status == ClubMembershipStatus.Unclaimed);

    /// <summary>Approved, not just asking.</summary>
    public static Task<bool> HasPlayerAsync(TennisDbContext db, Guid clubId, Guid userId, CancellationToken cancellationToken) =>
        Active(db).AnyAsync(m => m.ClubId == clubId && m.Player.UserId == userId, cancellationToken);

    /// <summary>
    /// As a member or asking. The news of an earlier no goes too, or it would show again: tell of a new one after this.
    /// Call it holding their holder's <see cref="ClubAdmission.LockEmailAsync"/>, which inviting to a Social takes
    /// before it checks the membership, so an invitation can't land after this.
    /// </summary>
    public static async Task RemoveAsync(TennisDbContext db, Guid clubId, Guid playerId, CancellationToken cancellationToken)
    {
        await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.PlayerId == playerId && m.Status != ClubMembershipStatus.Unclaimed)
            .ExecuteDeleteAsync(cancellationToken);
        await db.SocialInvitations
            .Where(i => i.PlayerId == playerId && i.Social.ClubId == clubId)
            .ExecuteDeleteAsync(cancellationToken);
        await db.UserNotifications
            .Where(n => n.ClubId == clubId && n.TakenOffPlayerId == playerId)
            .ExecuteDeleteAsync(cancellationToken);
    }

    public static ProblemHttpResult NotInClub() =>
        Refusals.Conflict(
            RefusalCode.NoPlayerInClub,
            title: "They have no player in this Club, so they can't be given a role in it.");
}
