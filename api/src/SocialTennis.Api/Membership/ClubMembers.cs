using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Membership;

/// <summary>Who plays in a Club: for the roles only someone in it may be given, and for what a League's Players see.</summary>
internal static class ClubMembers
{
    /// <summary>
    /// The Players in each Club: approved, not just asking. A Player removed, or who left, has no row. A League's Players
    /// see it (Home, their Leagues, its ladder, its Games) only while they're in its Club.
    /// </summary>
    public static IQueryable<ClubMembership> Active(TennisDbContext db) =>
        db.ClubMemberships.Where(m => m.Status == ClubMembershipStatus.Active);

    /// <summary>Whether this User holds a Player in the Club: approved, not just asking.</summary>
    public static Task<bool> HasPlayerAsync(TennisDbContext db, Guid clubId, Guid userId, CancellationToken cancellationToken) =>
        Active(db).AnyAsync(m => m.ClubId == clubId && m.Player.UserId == userId, cancellationToken);

    public static ProblemHttpResult NotInClub() =>
        Refusals.Conflict(
            RefusalCode.NoPlayerInClub,
            title: "They have no player in this Club, so they can't be given a role in it.");
}
