using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Notifications;

/// <summary>Whether notifications come to the phone or browser this session is on, and the key to turn them on with.</summary>
public static class GetPushDevice
{
    public static async Task<Ok<GetPushDeviceResponse>> HandleAsync(
        ClaimsPrincipal user, TennisDbContext db, IOptions<PushOptions> options, CancellationToken cancellationToken)
    {
        var sessionId = user.SessionId();
        var on = await db.PushDevices.AnyAsync(d => d.SessionTokenId == sessionId, cancellationToken);
        return TypedResults.Ok(new GetPushDeviceResponse(on, options.Value.Keys()?.Public));
    }
}
