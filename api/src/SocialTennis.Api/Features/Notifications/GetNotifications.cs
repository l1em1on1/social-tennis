using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Notifications;

public static class GetNotifications
{
    public static async Task<GetNotificationsResponse> HandleAsync(
        ClaimsPrincipal user, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        // In this order, so news that arrives between the two is current, not past.
        var recent = await ListAsync(NotificationInbox.RecentOf(db, user, clock), past: true, cancellationToken);
        var current = await ListAsync(NotificationInbox.Of(db, user, clock), past: false, cancellationToken);
        List<NotificationSummary> notifications = [.. current.UnionBy(recent, n => n.Id).OrderByDescending(n => n.SentAt).ThenBy(n => n.Id)];
        return new GetNotificationsResponse(notifications, new PageInfo(notifications.Count));
    }

    /// <summary>A past one asks nothing of them, so it's read, and where it led may have gone.</summary>
    private static Task<List<NotificationSummary>> ListAsync(
        IQueryable<UserNotification> notifications, bool past, CancellationToken cancellationToken) =>
        notifications
            .Select(n => new NotificationSummary(
                n.Id,
                n.Title,
                n.Lines,
                !past && n.LinkText != null && n.LinkPath != null ? new NotificationSummaryLink(n.LinkText, n.LinkPath) : null,
                n.SentAt,
                past || n.ReadAt != null,
                past))
            .ToListAsync(cancellationToken);
}
