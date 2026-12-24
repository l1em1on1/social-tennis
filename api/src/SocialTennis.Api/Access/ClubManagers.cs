using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Access;

/// <summary>Who answers for a Club, as <see cref="ManagerAccess"/> lets them in: its managers, and every Admin.</summary>
internal static class ClubManagers
{
    /// <summary>The Users who run this Club.</summary>
    /// <param name="adminEmails">The Admins by setting (<c>Auth:AdminEmails</c>), who hold no role of their own.</param>
    public static IQueryable<User> Of(TennisDbContext db, IReadOnlyCollection<string> adminEmails, Guid clubId) =>
        db.Users.Where(u => (u.Roles & UserRoles.Admin) == UserRoles.Admin
            || adminEmails.Contains(u.Email)
            || db.ClubRoles.Any(r => r.ClubId == clubId && r.UserId == u.Id && r.Kind == ClubRoleKind.Manager));

    /// <summary>The Clubs this User is a manager of, for one who isn't an Admin.</summary>
    public static IQueryable<Guid> ManagedBy(TennisDbContext db, Guid userId) =>
        db.ClubRoles.Where(r => r.UserId == userId && r.Kind == ClubRoleKind.Manager).Select(r => r.ClubId);
}
