using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>Those waiting for answers, and those on, in every Club the Player is in.</summary>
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

        var memberships = ClubMembers.Active(db).Where(m => m.PlayerId == playerId);
        var challenges = await ChallengeQueries.ReadAsync(
            ChallengeQueries.Live(db, clock.GetUtcNow())
                .Where(c => c.Players.Any(p => p.PlayerId == playerId) && memberships.Any(m => m.ClubId == c.ClubId)),
            userId,
            clock,
            cancellationToken);
        return TypedResults.Ok(new GetPlayerChallengesResponse(challenges, new PageInfo(challenges.Count)));
    }
}
