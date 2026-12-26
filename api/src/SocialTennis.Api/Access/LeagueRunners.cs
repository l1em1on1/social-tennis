using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Access;

/// <summary>Not an Admin, who may run every League but looks after none by that alone.</summary>
internal static class LeagueRunners
{
    /// <summary>
    /// Only while they hold a role that runs Leagues in the League's Club: taking the role takes what they run, and
    /// giving it back gives it back.
    /// </summary>
    public static IQueryable<LeagueManager> Given(TennisDbContext db) =>
        db.LeagueManagers.Where(m => db.ClubRoles.Any(r => r.ClubId == m.League.ClubId && r.UserId == m.UserId
            && (r.Kind == ClubRoleKind.Manager || r.Kind == ClubRoleKind.LeagueManager)));

    public static IQueryable<User> Of(TennisDbContext db, Guid clubId, Guid leagueId)
    {
        var given = Given(db);
        return db.Users.Where(u => db.ClubRoles.Any(r => r.ClubId == clubId && r.UserId == u.Id && r.Kind == ClubRoleKind.Manager)
            || given.Any(m => m.LeagueId == leagueId && m.UserId == u.Id));
    }
}
