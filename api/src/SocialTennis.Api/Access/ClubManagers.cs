using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Access;

/// <summary>Who answers for a Club, as <see cref="ManagerAccess"/> lets them in: its managers, and every Admin.</summary>
internal static class ClubManagers
{
    /// <summary>AdminEmails are the Admins by setting, who hold no role of their own.</summary>
    public static IQueryable<User> Of(TennisDbContext db, IReadOnlyCollection<string> adminEmails, Guid clubId) =>
        db.Users.Where(u => (u.Roles & UserRoles.Admin) == UserRoles.Admin
            || adminEmails.Contains(u.Email)
            || db.ClubRoles.Any(r => r.ClubId == clubId && r.UserId == u.Id && r.Kind == ClubRoleKind.Manager));

    public static IQueryable<Guid> ManagedBy(TennisDbContext db, Guid userId) =>
        db.ClubRoles.Where(r => r.UserId == userId && r.Kind == ClubRoleKind.Manager).Select(r => r.ClubId);
}
