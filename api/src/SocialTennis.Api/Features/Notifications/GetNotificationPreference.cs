using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Notifications.Contracts;

namespace SocialTennis.Api.Features.Notifications;

/// <summary>Which notifications the signed-in User gets: all of them, unless they turned them, or a group, off.</summary>
public static class GetNotificationPreference
{
    public static async Task<Results<Ok<GetNotificationPreferenceResponse>, NotFound>> HandleAsync(
        ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var isAdmin = user.IsInRole(SessionRoles.Admin);
        var managed = ClubManagers.ManagedBy(db, userId);
        var off = await db.Users
            .Where(u => u.Id == userId)
            .Select(u => new { All = u.NotificationsOff, Groups = u.NotificationGroupsOff, Manages = isAdmin || managed.Any() })
            .SingleOrDefaultAsync(cancellationToken);
        return off is null
            ? TypedResults.NotFound()
            : TypedResults.Ok(new GetNotificationPreferenceResponse(
                !off.All,
                !off.Groups.HasFlag(NotificationGroups.Games),
                !off.Groups.HasFlag(NotificationGroups.Socials),
                off.Manages ? !off.Groups.HasFlag(NotificationGroups.Managing) : null));
    }
}
