using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Notifications;

public sealed class NotificationDispatcher(
    TennisDbContext db,
    IEnumerable<INotificationComposer> composers,
    IEnumerable<INotificationChannel> channels,
    IOptions<NotificationOptions> options,
    IOptions<AuthOptions> authOptions,
    ILogger<NotificationDispatcher> logger)
{
    public async Task DispatchAsync(QueuedNotification queued, CancellationToken cancellationToken)
    {
        var (notification, audience) = queued;
        var kind = notification.GetType().Name;
        if (composers.FirstOrDefault(c => c.Kind == notification.GetType()) is not { } composer)
        {
            logger.LogError("No composer writes {Notification} notifications, so one wasn't sent", kind);
            return;
        }

        var selected = channels.Where(channel => options.Value.Allows(kind, channel.Channel)).ToArray();
        if (selected.Length == 0)
        {
            if (!options.Value.Enabled)
            {
                logger.LogInformation("Notifications:Enabled is off, skipping {Notification}", kind);
            }
            else
            {
                logger.LogInformation("No registered channel is enabled for {Notification}", kind);
            }
            return;
        }

        var recipients = await RecipientsAsync(audience, notification, cancellationToken);
        if (recipients.Count == 0)
        {
            logger.LogInformation("A {Notification} notification had nobody to go to", kind);
            return;
        }

        if (await composer.ComposeAsync(notification, cancellationToken) is not { } message)
        {
            logger.LogInformation("A {Notification} notification had nothing to say any more, so it wasn't sent", kind);
            return;
        }

        foreach (var channel in selected)
        {
            try
            {
                await channel.DeliverAsync(message, recipients, cancellationToken);
            }
            catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
            {
                logger.LogError(exception, "{Channel} couldn't deliver a {Notification} notification", channel.GetType().Name, kind);
            }
        }

        logger.LogInformation("Finished dispatching {Notification} for {Count} Users", kind, recipients.Count);
    }

    /// <summary>
    /// Read as it's delivered, so one who has left the Club since, or turned these off, isn't told.
    /// </summary>
    private async Task<IReadOnlyList<NotificationRecipient>> RecipientsAsync(
        NotificationAudience audience, Notification notification, CancellationToken cancellationToken)
    {
        var (playerIds, clubId, raisedBy, managers, socialId, leagueId, userId) = audience;
        var (group, mutedWith) = (notification.Group, notification.MutedWithSocial);
        var members = ClubMembers.Active(db).Where(m => m.ClubId == clubId && playerIds.Contains(m.PlayerId));
        var concerned = managers ? ClubManagers.Of(db, authOptions.Value.ConfiguredAdminEmails, clubId)
            : socialId is { } social ? SocialRunners.Of(db, clubId, social)
            : leagueId is { } league ? LeagueRunners.Of(db, clubId, league)
            : userId is { } asker ? db.Users.Where(u => u.Id == asker)
            : db.Users.Where(u => members.Any(m => m.Player.UserId == u.Id));
        var users = await concerned
            .Where(u => u.Id != raisedBy && !u.NotificationsOff && (u.NotificationGroupsOff & group) == 0)
            .Where(u => mutedWith == null || !db.SocialMutes.Any(m => m.SocialId == mutedWith && m.UserId == u.Id))
            .Select(u => new { u.Id, u.Email })
            .ToListAsync(cancellationToken);
        return [.. users.OrderBy(u => u.Email, StringComparer.Ordinal).Select(u => new NotificationRecipient(u.Id, u.Email))];
    }
}
