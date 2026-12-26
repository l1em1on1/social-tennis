using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Notifications;

public static class MarkNotificationsRead
{
    public static async Task<NoContent> HandleAsync(
        MarkNotificationsReadRequest request, ClaimsPrincipal user, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        // Npgsql writes a timestamptz only at offset zero.
        var through = request.Through!.Value.ToUniversalTime();
        var now = clock.GetUtcNow();
        await NotificationInbox.Of(db, user, clock)
            .Where(n => n.ReadAt == null && n.SentAt <= through)
            .ExecuteUpdateAsync(set => set.SetProperty(n => n.ReadAt, now), cancellationToken);
        return TypedResults.NoContent();
    }
}
