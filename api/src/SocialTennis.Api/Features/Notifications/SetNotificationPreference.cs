using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Notifications.Contracts;

namespace SocialTennis.Api.Features.Notifications;

public static class SetNotificationPreference
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        SetNotificationPreferenceRequest request, ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var changed = await db.Users
            .Where(u => u.Id == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(u => u.NotificationsOff, !request.On!.Value), cancellationToken);
        return changed == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
