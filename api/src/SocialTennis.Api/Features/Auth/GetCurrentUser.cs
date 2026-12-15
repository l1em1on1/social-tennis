using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Features.Auth.Contracts;

namespace SocialTennis.Api.Features.Auth;

public static class GetCurrentUser
{
    public static async Task<Ok<GetCurrentUserResponse>> HandleAsync(
        ClaimsPrincipal user, ManagerAccess access, CancellationToken cancellationToken)
    {
        // The route needs a signed-in User, whose session always carries both claims.
        var email = user.FindFirstValue(ClaimTypes.Email)!;
        var roles = await access.RolesAsync(user, cancellationToken);
        return TypedResults.Ok(new GetCurrentUserResponse(
            user.UserId(), email, user.IsInRole(SessionRoles.Admin), roles.RunsLeagues, roles.RunsAClub, roles.RunsSocials));
    }
}
