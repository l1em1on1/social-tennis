using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A Social's weeks, a page at a time (ADR-0012): those to come, soonest first, from the one being played to four
/// weeks ahead (<see cref="Domain.Social.WeeksAhead"/>), cancelled ones among them; or those past, the latest first.
/// </summary>
public static class GetSocialSessions
{
    public const int DefaultLimit = 10;

    /// <summary>A year's weeks: past weeks still come a page at a time.</summary>
    public const int MaxLimit = 52;

    /// <param name="past">The weeks over, not those to come.</param>
    /// <param name="offset">How many weeks to skip.</param>
    /// <param name="limit">How many to return, 1 to <see cref="MaxLimit"/>.</param>
    public static async Task<Results<Ok<GetSocialSessionsResponse>, NotFound, ValidationProblem>> HandleAsync(
        Guid socialId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        [FromQuery] bool past = false,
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

        var now = clock.GetUtcNow();
        var schedule = past
            ? await SocialSchedule.ReadPastAsync(db, socialId, now, offset, limit, cancellationToken)
            : await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken);
        if (schedule is null)
        {
            return TypedResults.NotFound();
        }

        // Those to come are a handful, paged here; those past are as many as it has run, paged where they're read.
        var (weeks, total) = past ? schedule.Weeks.Past(now, offset, limit) : Page(schedule.Weeks.Upcoming(now), offset, limit);
        var runs = await access.RunsSocialAsync(user, socialId, cancellationToken);
        return TypedResults.Ok(new GetSocialSessionsResponse(
            [.. weeks.Select(week => SocialSessionSummary.Of(week, schedule.Courts, runs))],
            new PageInfo(total, offset, limit)));
    }

    private static (IReadOnlyList<SocialWeek> Weeks, int Total) Page(IReadOnlyList<SocialWeek> weeks, int offset, int limit) =>
        ([.. weeks.Skip(offset).Take(limit)], weeks.Count);
}
