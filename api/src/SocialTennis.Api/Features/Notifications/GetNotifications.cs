using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Notifications;

public static class GetNotifications
{
    public static async Task<GetNotificationsResponse> HandleAsync(
        ClaimsPrincipal user, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        var notifications = await NotificationInbox.Of(db, user, clock)
            .OrderByDescending(n => n.SentAt)
            .ThenBy(n => n.Id)
            .Select(n => new NotificationSummary(
                n.Id,
                n.Title,
                n.Lines,
                n.LinkText != null && n.LinkPath != null ? new NotificationSummaryLink(n.LinkText, n.LinkPath) : null,
                n.SentAt,
                n.ReadAt != null))
            .ToListAsync(cancellationToken);
        return new GetNotificationsResponse(notifications, new PageInfo(notifications.Count));
    }
}
