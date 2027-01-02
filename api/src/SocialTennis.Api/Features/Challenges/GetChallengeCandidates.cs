using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>Shows any member the Club's others, with their Levels (ADR-0024).</summary>
public static class GetChallengeCandidates
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    public static async Task<Results<Ok<GetChallengeCandidatesResponse>, NotFound, ValidationProblem>> HandleAsync(
        Guid clubId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        [FromQuery] string? q = null,
        [FromQuery] int offset = 0,
        [FromQuery] int limit = DefaultLimit,
        CancellationToken cancellationToken = default)
    {
        var errors = new Dictionary<string, string[]>();
        errors.CheckSearch(q, Player.NameMaxLength);
        errors.CheckPage(offset, limit, MaxLimit);
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var userId = user.UserId();
        var members = ClubMembers.Active(db).Where(m => m.ClubId == clubId);
        if (await members
            .Where(m => m.PlayerId == playerId && m.Player.UserId == userId)
            .Select(m => m.Club.TimeZone)
            .SingleOrDefaultAsync(cancellationToken) is not { } timeZone)
        {
            return TypedResults.NotFound();
        }

        var search = q?.Trim() ?? "";
        var named = LikePattern.Exactly(search);
        var matching = members.Where(m => m.PlayerId != playerId
            && EF.Functions.ILike(m.Player.Name, LikePattern.Containing(search), LikePattern.Escape));
        var total = await matching.CountAsync(cancellationToken);
        // Whoever has just that name comes first: a page can't show one of them as the only one.
        var candidates = await matching
            .OrderByDescending(m => EF.Functions.ILike(m.Player.Name, named, LikePattern.Escape))
            .ThenBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Skip(offset)
            .Take(limit)
            .Select(m => new ChallengeCandidate(m.PlayerId, m.Player.Name, m.Level))
            .ToListAsync(cancellationToken);
        var today = ClubCalendar.Today(timeZone, clock);
        return TypedResults.Ok(new GetChallengeCandidatesResponse(
            candidates, new PageInfo(total, offset, limit), today, ChallengeDates.LastDay(today)));
    }
}
