using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Notifications.Contracts;

namespace SocialTennis.Api.Features.Notifications;

/// <summary>Whether the signed-in User gets notifications (#22): on, unless they turned them off.</summary>
public static class GetNotificationPreference
{
    public static async Task<Results<Ok<GetNotificationPreferenceResponse>, NotFound>> HandleAsync(
        ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var off = await db.Users.Where(u => u.Id == userId).Select(u => (bool?)u.NotificationsOff).SingleOrDefaultAsync(cancellationToken);
        return off is { } isOff
            ? TypedResults.Ok(new GetNotificationPreferenceResponse(!isOff))
            : TypedResults.NotFound();
    }
}
