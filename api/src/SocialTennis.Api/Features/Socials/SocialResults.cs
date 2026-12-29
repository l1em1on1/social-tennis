using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

internal static class SocialResults
{
    internal sealed record Appearance(
        Guid GameId, DateOnly Date, bool Singles,
        Guid? PlayerId, Guid? EntryId, int Place, string Name, bool Yours, int Won, int Lost);

    public static async Task<List<IGrouping<Guid, Appearance>>> ReadAsync(
        TennisDbContext db, IQueryable<Social> socials, Guid userId, DateOnly today, bool recent, CancellationToken cancellationToken)
    {
        var start = ClubCalendar.StatsStart(today, recent);

        // Only the names kept when the round scored tell us who played after a swap or removal.
        var results = await (
            from game in db.SocialGames
            join social in socials on game.SocialId equals social.Id
            where game.Date >= start && game.Date <= today && game.Side1Games != null && game.Side2Games != null
            join place in db.SocialRoundPlaces
                on new { game.SocialId, game.Date, game.Round } equals new { place.SocialId, place.Date, place.Round }
            let first = place.Place == game.Side1First || place.Place == game.Side1Second
            where first || place.Place == game.Side2First || place.Place == game.Side2Second
            select new Appearance(
                game.Id, game.Date, game.Side1Second == null,
                place.PlayerId ?? place.CreditedPlayerId, place.EntryId, place.Place,
                place.Player != null ? place.Player.Name
                    : place.CreditedPlayer != null ? place.CreditedPlayer.Name
                    : place.GuestName ?? SocialReply.ForgottenGuestName,
                place.Player != null ? place.Player.UserId == userId
                    : place.CreditedPlayer != null && place.CreditedPlayer.UserId == userId,
                first ? game.Side1Games!.Value : game.Side2Games!.Value,
                first ? game.Side2Games!.Value : game.Side1Games!.Value)).ToListAsync(cancellationToken);

        return results.GroupBy(r => r.GameId)
            .Where(c => c.Count() == (c.First().Singles ? 2 : 4)).ToList();
    }
}
