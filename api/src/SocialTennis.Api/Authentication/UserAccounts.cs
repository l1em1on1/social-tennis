using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Authentication;

public static class UserAccounts
{
    /// <summary>
    /// Safe inside a transaction and against a concurrent first sign-in: the insert yields to an existing row. A User
    /// row is no proof anyone has signed in: one exists too for any address a Manager added a Player for.
    /// </summary>
    public static async Task<Guid> EnsureAsync(
        TennisDbContext db, string normalizedEmail, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var id = Guid.NewGuid();
        // Every NOT NULL column by name: the schema holds the model's defaults
        // and no others (docs/architecture.md, "Database and migrations"), so a
        // column left out here fails the insert.
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO "Users" ("Id", "Email", "CreatedAt", "Roles", "NotificationsOff", "NotificationGroupsOff", "ToldOfOwnChanges")
            VALUES ({id}, {normalizedEmail}, {now}, 0, false, 0, false)
            ON CONFLICT ("Email") DO NOTHING
            """,
            cancellationToken);
        return await db.Users.Where(u => u.Email == normalizedEmail).Select(u => u.Id).SingleAsync(cancellationToken);
    }
}
