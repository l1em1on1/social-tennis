using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Access;

/// <summary>Not an Admin, who may run every Social but looks after none by that alone.</summary>
internal static class SocialRunners
{
    /// <summary>
    /// Only while they hold the Social manager role in the Social's Club: taking the role takes what they run, and
    /// giving it back gives it back.
    /// </summary>
    public static IQueryable<SocialManager> Given(TennisDbContext db) =>
        db.SocialManagers.Where(m => db.ClubRoles.Any(r =>
            r.UserId == m.UserId && r.Kind == ClubRoleKind.SocialManager && r.ClubId == m.Social.ClubId));

    public static IQueryable<User> Of(TennisDbContext db, Guid clubId, Guid socialId)
    {
        var given = Given(db);
        return db.Users.Where(u => db.ClubRoles.Any(r => r.ClubId == clubId && r.UserId == u.Id && r.Kind == ClubRoleKind.Manager)
            || given.Any(m => m.SocialId == socialId && m.UserId == u.Id));
    }
}
