using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Notifications;

public static class RemovePushDevice
{
    public static async Task<NoContent> HandleAsync(ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        var sessionId = user.SessionId();
        await db.PushDevices.Where(d => d.SessionTokenId == sessionId).ExecuteDeleteAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
