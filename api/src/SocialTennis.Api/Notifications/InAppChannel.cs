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
    public Task DeliverAsync(NotificationMessage message, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken)
    {
        Guid[] userIds = [.. recipients.Select(r => r.UserId)];
        string[] lines = [.. message.Lines];
        var (subject, link) = (message.Subject, message.Link);
        Guid[]? placed = subject.PlacePlayerIds is { } players ? [.. players] : null;
        return db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO "UserNotifications" ("Id", "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId", "LeagueId", "PlacePlayerIds", "TakenOffPlayerId", "CourtsToFill", "Opening", "Title", "Lines", "LinkText", "LinkPath", "SentAt")
            SELECT gen_random_uuid(), u."Id", {subject.GameId}::uuid, {subject.SocialId}::uuid, {subject.PlayerId}::uuid, {subject.WeekDate}::date, {subject.ClubId}::uuid, {subject.LeagueId}::uuid,
                {placed}::uuid[], {subject.TakenOffPlayerId}::uuid, {subject.CourtsToFill}::int, {subject.IsOpening}, {message.Title}, {lines}, {link?.Text}::text, {link?.Path}::text, {clock.GetUtcNow()}
            FROM "Users" u
            WHERE u."Id" = ANY ({userIds})
            ON CONFLICT ("UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId", "TakenOffPlayerId", "LeagueId") DO UPDATE SET
                "PlacePlayerIds" = EXCLUDED."PlacePlayerIds",
                "CourtsToFill" = EXCLUDED."CourtsToFill",
                "Opening" = EXCLUDED."Opening",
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
