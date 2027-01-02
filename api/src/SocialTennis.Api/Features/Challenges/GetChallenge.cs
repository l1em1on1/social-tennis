using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;

namespace SocialTennis.Api.Features.Challenges;

public static class GetChallenge
{
    public static async Task<Results<Ok<GetChallengeResponse>, NotFound>> HandleAsync(
        Guid challengeId, ClaimsPrincipal user, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var read = await ChallengeQueries.ReadAsync(
            ChallengeQueries.SeenBy(db, userId).Where(c => c.Id == challengeId), userId, clock, cancellationToken);
        return read is [var challenge]
            ? TypedResults.Ok(new GetChallengeResponse(challenge, ChallengeDates.LastDay(challenge.Today)))
            : TypedResults.NotFound();
    }
}
