using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Challenges.Contracts;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>Those waiting for answers, and those on with no approved score yet, in every Club the Player is in.</summary>
public static class GetPlayerChallenges
{
    public static async Task<Results<Ok<GetPlayerChallengesResponse>, NotFound>> HandleAsync(
        Guid playerId, ClaimsPrincipal user, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (!await HeldPlayers.IsHeldByAsync(db, playerId, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var live = ChallengeQueries.Live(db, clock.GetUtcNow());
        var challenges = await ChallengeQueries.ReadAsync(
            ChallengeQueries.Of(db, playerId)
                .Where(c => live.Any(l => l.Id == c.Id))
                .OrderBy(c => c.Date)
                .ThenBy(c => c.StartTime)
                .ThenBy(c => c.Id),
            userId,
            clock,
            cancellationToken);
        return TypedResults.Ok(new GetPlayerChallengesResponse(challenges, new PageInfo(challenges.Count)));
    }
}
