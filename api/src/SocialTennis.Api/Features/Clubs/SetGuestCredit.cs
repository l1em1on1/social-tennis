using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Clubs.Queries;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Clubs;

public static class SetGuestCredit
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId, Guid playerId, SetGuestCreditRequest request, TennisDbContext db, TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var ids = request.Results.Select(r => r.GameId).Distinct().ToList();
        var scoped = db.SocialGames.Where(g => ids.Contains(g.Id) && g.Draw.Session.Social.ClubId == clubId);
        var socials = await scoped.Select(g => g.SocialId).Distinct().OrderBy(id => id).ToListAsync(cancellationToken);
        if (socials.Count == 0)
        {
            return TypedResults.NotFound();
        }

        // Admission first and then each Social in ID order, as in account deletion. Check the member again inside.
        await using var transaction = await SocialLock.BeginForPlayerAsync(db, socials[0], playerId, cancellationToken);
        foreach (var social in socials.Skip(1))
        {
            await SocialLock.TakeAsync(db, social, cancellationToken);
        }

        if (request.Link && !await ClubMembers.Active(db).AnyAsync(m => m.ClubId == clubId && m.PlayerId == playerId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var games = await scoped.Where(g => g.Side1Games != null && socials.Contains(g.SocialId))
            .ToDictionaryAsync(g => g.Id, cancellationToken);
        if (games.Count != ids.Count)
        {
            return TypedResults.NotFound();
        }

        // A score correction keeps its recorded places. Never resolve a guest from the current list or by name.
        var held = await db.SocialRoundPlaces.Where(p => scoped.Any(g =>
            g.SocialId == p.SocialId && g.Date == p.Date && g.Round == p.Round)).ToListAsync(cancellationToken);
        var first = GuestCredits.EarliestName(clock);
        foreach (var key in request.Results)
        {
            var game = games[key.GameId];
            var round = held.Where(p => p.SocialId == game.SocialId && p.Date == game.Date && p.Round == game.Round);
            var place = round.SingleOrDefault(p => p.Place == key.Place);
            var (one, two) = game.Sides();
            if (place is null || place.PlayerId != null || (!one.Contains(key.Place) && !two.Contains(key.Place)))
            {
                return TypedResults.NotFound();
            }

            if (request.Link
                ? place.GuestName is null || place.Date < first || place.CreditedPlayerId != null
                    || round.Any(p => p.PlayerId == playerId || p.CreditedPlayerId == playerId)
                : place.CreditedPlayerId != playerId)
            {
                return Refusals.Conflict(RefusalCode.ListChanged, title: "The selected guest results cannot be credited or undone together.");
            }

            place.CreditedPlayerId = request.Link ? playerId : null;
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
