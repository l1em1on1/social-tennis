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

    /// <summary>
    /// The Players a Club's Ratings are worked out for, and its Past results' names are matched to: its members, and its
    /// unclaimed Players (<see cref="ClubMembershipStatus.Unclaimed"/>), who are in it for nothing else.
    /// </summary>
    public static IQueryable<ClubMembership> Rated(TennisDbContext db) =>
        db.ClubMemberships.Where(m => m.Status == ClubMembershipStatus.Active || m.Status == ClubMembershipStatus.Unclaimed);

    /// <summary>Whether this User holds a Player in the Club: approved, not just asking.</summary>
    public static Task<bool> HasPlayerAsync(TennisDbContext db, Guid clubId, Guid userId, CancellationToken cancellationToken) =>
        Active(db).AnyAsync(m => m.ClubId == clubId && m.Player.UserId == userId, cancellationToken);

    /// <summary>
    /// Takes the Player out of the Club, as a member or asking: their membership goes, with its Level and Rating, and so
    /// do their invitations to its Socials, so one who comes back starts again (CONTEXT.md, Level, Social), and the news
    /// of an earlier no, which would show again with no membership to say it's old: tell of a new one after this. Call it
    /// holding their holder's <see cref="ClubAdmission.LockEmailAsync"/>, which inviting to a Social takes before it
    /// checks the membership, so an invitation can't land after this; a Former player has no email, and can't be
    /// invited.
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
