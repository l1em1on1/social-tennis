using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Notifications;

/// <summary>How many of the signed-in User's Notifications they haven't read, for the bell on every page.</summary>
public static class GetUnreadNotificationCount
{
    public static async Task<GetUnreadNotificationCountResponse> HandleAsync(
        ClaimsPrincipal user, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken) =>
        new(await NotificationInbox.Of(db, user, clock).CountAsync(n => n.ReadAt == null, cancellationToken));
}
