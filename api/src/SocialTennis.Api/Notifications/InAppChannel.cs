using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Notifications in the app (ADR-0040): keeps the message for each User to read there
/// (<see cref="Domain.UserNotification"/>). Files are left out: the page the link opens offers them.
/// </summary>
public sealed class InAppChannel(TennisDbContext db, TimeProvider clock) : INotificationChannel
{
    public DeliveryChannel Channel => DeliveryChannel.InApp;

    /// <remarks>
    /// One statement, so two API instances telling a User about the same thing leave one row. It selects from Users, so
    /// one deleted since the recipients were read is passed over, and the others are still told.
    /// </remarks>
    public Task DeliverAsync(
        NotificationMessage message, Guid clubId, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken)
    {
        Guid[] userIds = [.. recipients.Select(r => r.UserId)];
        string[] lines = [.. message.Lines];
        return db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO "UserNotifications" ("Id", "UserId", "ClubId", "About", "Title", "Lines", "LinkText", "LinkPath", "SentAt")
            SELECT gen_random_uuid(), u."Id", {clubId}, {message.About}, {message.Title}, {lines}, {message.Link?.Text}, {message.Link?.Path}, {clock.GetUtcNow()}
            FROM "Users" u
            WHERE u."Id" = ANY ({userIds})
            ON CONFLICT ("UserId", "About") DO UPDATE SET
                "Title" = EXCLUDED."Title",
                "Lines" = EXCLUDED."Lines",
                "LinkText" = EXCLUDED."LinkText",
                "LinkPath" = EXCLUDED."LinkPath",
                "SentAt" = EXCLUDED."SentAt",
                "ReadAt" = NULL
            """,
            cancellationToken);
    }
}
