using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

public static class GetSocialStats
{
    public static async Task<Results<Ok<GetSocialStatsResponse>, NotFound>> HandleAsync(
        Guid socialId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        bool recent = false,
        CancellationToken cancellationToken = default)
    {
        var social = await db.Socials.Where(s => s.Id == socialId)
            .Select(s => new { s.Name, s.Club.TimeZone }).SingleOrDefaultAsync(cancellationToken);
        if (social is null)
        {
            return TypedResults.NotFound();
        }

        var userId = user.UserId();
        var today = ClubCalendar.Today(social.TimeZone, clock);
        var courts = await SocialResults.ReadAsync(db, db.Socials.Where(s => s.Id == socialId), userId, today, recent, cancellationToken);

        // A guest entry belongs to one week. After removal, use the weekly table's name and place fallback.
        var players = courts.SelectMany(c => c)
            .Where(r => r.GameId != null || r.PlayerId != null)
            .GroupBy(r => (r.PlayerId, GuestDate: r.PlayerId is null ? (DateOnly?)r.Date : null,
                Entry: r.PlayerId is null ? r.EntryId : null,
                Removed: r.PlayerId is null && r.EntryId is null ? (r.Name, r.Place) : default))
            .Select(group => new SocialStatsRow(
                group.First().Name,
                group.First().Yours,
                group.Key.GuestDate,
                group.Select(r => r.Date).Distinct().Count(),
                group.Count(r => r.Won > r.Lost),
                group.Count(r => r.Won == r.Lost),
                group.Count(r => r.Won < r.Lost),
                group.Sum(r => r.Won),
                group.Sum(r => r.Lost)))
            .OrderByDescending(p => p.Wins)
            .ThenByDescending(p => p.GamesFor - p.GamesAgainst)
            .ThenBy(p => p.Name, StringComparer.OrdinalIgnoreCase)
            .ThenByDescending(p => p.GuestDate)
            .ToList();

        return TypedResults.Ok(new GetSocialStatsResponse(
            social.Name, courts.Select(c => c.First().Date).Distinct().Count(), courts.Count, players));
    }
}
