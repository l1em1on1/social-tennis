using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.Features.Games;

public static class GetSubstituteCandidatesAsManager
{
    public static Task<Results<Ok<GetSubstituteCandidatesResponse>, NotFound, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        CancellationToken cancellationToken) =>
        GetSubstituteCandidates.HandleAsync(gameId, null, user, db, access, cancellationToken);
}
