using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Notifications.Contracts;

namespace SocialTennis.Api.Features.Notifications;

/// <summary>
/// The signed-in User turns one group of their notifications off, or on again. Off, none of its kinds is sent to them
/// on any channel, from the next notification delivered. The main switch (<see cref="SetNotificationPreference"/>)
/// stands above it: turned off and on again, it leaves the groups as they were.
/// </summary>
public static class SetNotificationGroup
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        string group, SetNotificationGroupRequest request, ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        // The route matches the group in any case, so parse it the same way.
        var changing = Enum.Parse<NotificationGroups>(group, ignoreCase: true);
        var userId = user.UserId();
        var users = db.Users.Where(u => u.Id == userId);
        // From the value in the row, so two groups switched at once are both kept.
        var changed = request.On!.Value
            ? await users.ExecuteUpdateAsync(
                set => set.SetProperty(u => u.NotificationGroupsOff, u => u.NotificationGroupsOff & ~changing), cancellationToken)
            : await users.ExecuteUpdateAsync(
                set => set.SetProperty(u => u.NotificationGroupsOff, u => u.NotificationGroupsOff | changing), cancellationToken);
        return changed == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
