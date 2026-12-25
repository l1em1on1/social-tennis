using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Access;

/// <summary>
/// Who runs a Social by a role of their own, as <see cref="ManagerAccess"/> lets them in: its Club's managers, and the
/// Social managers given it. Not an Admin, who may run every Social but looks after none by that alone.
/// </summary>
internal static class SocialRunners
{
    /// <summary>
    /// The Socials given to Users, or that they created, that count: while they hold the Social manager role in the
    /// Social's Club. Taking the role takes what they run; giving it back gives it back.
    /// </summary>
    public static IQueryable<SocialManager> Given(TennisDbContext db) =>
        db.SocialManagers.Where(m => db.ClubRoles.Any(r =>
            r.UserId == m.UserId && r.Kind == ClubRoleKind.SocialManager && r.ClubId == m.Social.ClubId));

    /// <summary>The Users who run this Social, of this Club.</summary>
    public static IQueryable<User> Of(TennisDbContext db, Guid clubId, Guid socialId)
    {
        var given = Given(db);
        return db.Users.Where(u => db.ClubRoles.Any(r => r.ClubId == clubId && r.UserId == u.Id && r.Kind == ClubRoleKind.Manager)
            || given.Any(m => m.SocialId == socialId && m.UserId == u.Id));
    }
}
