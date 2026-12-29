using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Clubs;

public static class GetGuestResults
{
    public const int Limit = 50;

    public static async Task<Results<Ok<GetGuestResultsResponse>, NotFound, ValidationProblem>> HandleAsync(
        Guid clubId, Guid playerId, TennisDbContext db, TimeProvider clock,
        [FromQuery] string? q = null, [FromQuery] bool linked = false, [FromQuery] int offset = 0,
        CancellationToken cancellationToken = default)
    {
        var errors = new Dictionary<string, string[]>();
        errors.CheckSearch(q, SocialReply.GuestNameMaxLength);
        errors.CheckPage(offset, Limit, Limit);
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var name = await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId && m.PlayerId == playerId)
            .Select(m => m.Player.Name)
            .SingleOrDefaultAsync(cancellationToken);
        if (name is null)
        {
            return TypedResults.NotFound();
        }

        var first = EarliestName(clock);
        var pattern = LikePattern.Containing(string.IsNullOrWhiteSpace(q) ? name : q.Trim());
        var places = db.SocialRoundPlaces.Where(p => p.PlayerId == null && p.Draw.Session.Social.ClubId == clubId);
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
                    select new GuestResult(
                        game.Id, place.Place, place.Date >= first ? place.GuestName : null, place.Draw.Session.Social.Name,
                        place.Date, place.Round, game.Court,
                        side1 ? game.Side1Games!.Value : game.Side2Games!.Value,
                        side1 ? game.Side2Games!.Value : game.Side1Games!.Value, linked);
        var total = await query.CountAsync(cancellationToken);
        var results = await query.Skip(offset).Take(Limit).ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetGuestResultsResponse(name, results, new PageInfo(total, offset, Limit)));
    }

    internal static DateOnly EarliestName(TimeProvider clock) =>
        DateOnly.FromDateTime(clock.GetUtcNow().AddMonths(-SocialReply.GuestNameMonths).UtcDateTime);
}
