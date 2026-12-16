using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// <see cref="GetSubstituteCandidates"/> for a manager of the League acting as no Player. The same answers, and not
/// running the League is a 403 <c>not-on-side</c>.
/// </summary>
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
