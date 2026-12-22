using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Notifications;

/// <summary>The signed-in User turns notifications off for the phone or browser they're on. Their other devices stay on.</summary>
public static class RemovePushDevice
{
    public static async Task<NoContent> HandleAsync(ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        var sessionId = user.SessionId();
        await db.PushDevices.Where(d => d.SessionTokenId == sessionId).ExecuteDeleteAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
