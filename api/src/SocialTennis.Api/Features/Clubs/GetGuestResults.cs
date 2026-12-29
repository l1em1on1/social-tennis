using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Clubs.Queries;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Clubs;

public static class GetGuestResults
{
    public static async Task<Results<Ok<GetGuestResultsResponse>, NotFound, ValidationProblem>> HandleAsync(
        Guid clubId, Guid playerId, TennisDbContext db, TimeProvider clock,
        [FromQuery] string? q = null, [FromQuery] bool linked = false, [FromQuery] int offset = 0,
        CancellationToken cancellationToken = default)
    {
        var errors = new Dictionary<string, string[]>();
        errors.CheckSearch(q, SocialReply.GuestNameMaxLength);
        errors.CheckPage(offset, GuestCredits.Limit, GuestCredits.Limit);
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var places = GuestCredits.Places(db, clubId);
        var name = await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId && m.PlayerId == playerId)
            .Select(m => m.Player.Name)
            .SingleOrDefaultAsync(cancellationToken);
        var former = name is null;
        if (former && linked)
        {
            name = await places.Where(p => p.CreditedPlayerId == playerId)
                .Select(p => p.CreditedPlayer!.Name).FirstOrDefaultAsync(cancellationToken);
        }
        if (name is null)
        {
            return TypedResults.NotFound();
        }

        var first = GuestCredits.EarliestName(clock);
        var pattern = LikePattern.Containing(string.IsNullOrWhiteSpace(q) ? name : q.Trim());
        // Previously credited results remain reversible even when the original name has been forgotten.
        places = linked
            ? places.Where(p => p.CreditedPlayerId == playerId)
            : places.Where(p => p.CreditedPlayerId == null && p.Date >= first && p.GuestName != null
                && EF.Functions.ILike(p.GuestName, pattern, LikePattern.Escape)
                && !db.SocialRoundPlaces.Any(other => other.SocialId == p.SocialId && other.Date == p.Date
                    && other.Round == p.Round && (other.PlayerId == playerId || other.CreditedPlayerId == playerId)));

        var query = from place in places
                    join game in db.SocialGames
                        on new { place.SocialId, place.Date, place.Round } equals new { game.SocialId, game.Date, game.Round }
                    let side1 = place.Place == game.Side1First || place.Place == game.Side1Second
                    where game.Side1Games != null && (side1 || place.Place == game.Side2First || place.Place == game.Side2Second)
                    orderby place.Date descending, place.SocialId, place.Round, place.Place
                    select new
                    {
                        game.Id,
                        place.Place,
                        place.GuestName,
                        game.Draw.Session.Social.Name,
                        place.Date,
                        game.Round,
                        game.Court,
                        Picks = game.Draw.Session.CourtIds ?? game.Draw.Session.Social.CourtIds,
                        Won = side1 ? game.Side1Games!.Value : game.Side2Games!.Value,
                        Lost = side1 ? game.Side2Games!.Value : game.Side1Games!.Value,
                    };
        var total = await query.CountAsync(cancellationToken);
        var rows = await query.Skip(offset).Take(GuestCredits.Limit).ToListAsync(cancellationToken);
        var courts = await db.Courts.Where(c => c.ClubId == clubId).ToDictionaryAsync(c => c.Id, c => c.Number, cancellationToken);
        var results = rows.Select(row => new GuestResult(
            row.Id, row.Place, row.Date >= first ? row.GuestName : null, row.Name, row.Date, row.Round,
            row.Picks.Where(courts.ContainsKey).Select(id => (int?)courts[id]).ElementAtOrDefault(row.Court - 1),
            row.Won, row.Lost, linked)).ToList();
        return TypedResults.Ok(new GetGuestResultsResponse(name, former, results, new PageInfo(total, offset, GuestCredits.Limit)));
    }
}
