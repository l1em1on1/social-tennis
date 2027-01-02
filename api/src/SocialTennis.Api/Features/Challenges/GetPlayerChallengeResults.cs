using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>Those with an approved score, in every Club the Player is in.</summary>
public static class GetPlayerChallengeResults
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    public static async Task<Results<Ok<GetPlayerChallengeResultsResponse>, NotFound, ValidationProblem>> HandleAsync(
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        [FromQuery] int offset = 0,
        [FromQuery] int limit = DefaultLimit,
        CancellationToken cancellationToken = default)
    {
        var errors = new Dictionary<string, string[]>();
        errors.CheckPage(offset, limit, MaxLimit);
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var userId = user.UserId();
        if (!await HeldPlayers.IsHeldByAsync(db, playerId, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var approved = ChallengeQueries.Of(db, playerId).Where(ChallengeQueries.Approved(clock.GetUtcNow()));
        var total = await approved.CountAsync(cancellationToken);
        var challenges = await ChallengeQueries.ReadAsync(
            approved
                .OrderByDescending(c => c.Date)
                .ThenByDescending(c => c.StartTime)
                .ThenBy(c => c.Id)
                .Skip(offset)
                .Take(limit),
            userId,
            clock,
            cancellationToken);
        return TypedResults.Ok(new GetPlayerChallengeResultsResponse(challenges, new PageInfo(total, offset, limit)));
    }
}
