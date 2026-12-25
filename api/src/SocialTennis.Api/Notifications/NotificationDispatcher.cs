using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Finds the composer for a notification, selects the permitted channels, then resolves the eligible Users
/// (ADR-0040). Composes one message and passes it to each selected channel in turn.
/// </summary>
/// <remarks>
/// One channel failing is logged and the others still go. A kind with no composer is an error, logged, and sends
/// nothing. The queue calls this; nothing in a request does.
/// </remarks>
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
        // By the notification's own type: a new kind is a record and its composer, never a case here.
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
    /// The Users the audience names, each once. Those holding its Players: a User holding two of them (a parent and a
    /// child in one Game) is told once, and only for a Player still in the audience's Club, read as it's delivered; not
    /// a Former player's (held by nobody). Or those who run the Club, the Social or the League, as they are then, or the one User it's for. Not the User who raised it, and
    /// not a User who turned notifications off, or this group, or this Social's own.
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
