using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Challenges;

public static class GetClubChallengeResults
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    public static async Task<Results<Ok<GetClubChallengeResultsResponse>, ValidationProblem>> HandleAsync(
        Guid clubId,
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

        var seen = ChallengeQueries.SeenByClub(db, clubId, clock.GetUtcNow());
        var total = await seen.CountAsync(cancellationToken);
        var challenges = await seen
            .AsNoTracking()
            .Include(c => c.Players).ThenInclude(p => p.Player)
            .Include(c => c.Score)
            .OrderByDescending(c => c.Date)
            .ThenByDescending(c => c.StartTime)
            .ThenBy(c => c.Id)
            .Skip(offset)
            .Take(limit)
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetClubChallengeResultsResponse([.. challenges.Select(ResultOf)], new PageInfo(total, offset, limit)));
    }

    private static ClubChallengeResult ResultOf(Challenge challenge)
    {
        var names = ChallengeOrder.Of(challenge).ToLookup(p => p.Side, p => p.Player.Name);
        var score = challenge.Score!;
        return new ClubChallengeResult(
            challenge.Id, challenge.Kind, challenge.Date, [.. names[1]], [.. names[2]], challenge.ScoreFormat, score.Sets, score.Winner, score.Retired);
    }
}
