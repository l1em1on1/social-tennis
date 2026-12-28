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
        var start = recent ? today.AddDays(1 - (12 * 7)) : DateOnly.MinValue;

        // Only the names kept when the round scored tell us who played after a swap or removal.
        var results = await (
            from game in db.SocialGames
            where game.SocialId == socialId && game.Date >= start && game.Date <= today
                && game.Side1Games != null && game.Side2Games != null
            join place in db.SocialRoundPlaces
                on new { game.SocialId, game.Date, game.Round } equals new { place.SocialId, place.Date, place.Round }
            let first = place.Place == game.Side1First || place.Place == game.Side1Second
            where first || place.Place == game.Side2First || place.Place == game.Side2Second
            select new
            {
                game.Id,
                game.Date,
                Singles = game.Side1Second == null,
                place.PlayerId,
                place.EntryId,
                place.Place,
                Name = place.Player != null ? place.Player.Name : place.GuestName ?? SocialReply.ForgottenGuestName,
                Yours = place.Player != null && place.Player.UserId == userId,
                Won = first ? game.Side1Games!.Value : game.Side2Games!.Value,
                Lost = first ? game.Side2Games!.Value : game.Side1Games!.Value,
            }).ToListAsync(cancellationToken);

        var courts = results.GroupBy(r => r.Id)
            .Where(c => c.Count() == (c.First().Singles ? 2 : 4)).ToList();

        // A guest entry belongs to one week. After removal, use the weekly table's name and place fallback.
        var players = courts.SelectMany(c => c)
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
