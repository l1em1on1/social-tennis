using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Notifications.Contracts;

namespace SocialTennis.Api.Features.Notifications;

/// <summary>
/// The signed-in User turns their notifications off, or on again (#22). Off, nothing is sent to them on any channel,
/// from the next notification delivered, those already queued included. Sign-in links still come.
/// </summary>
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
