using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

internal static class SocialResults
{
    internal sealed record Appearance(
        Guid? GameId, DateOnly Date, bool Singles,
        Guid? PlayerId, Guid? EntryId, int Place, string Name, bool Yours, int Won, int Lost);

    public static async Task<List<Appearance[]>> ReadAsync(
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

        var courts = results.GroupBy(r => r.GameId)
            .Where(c => c.Count() == (c.First().Singles ? 2 : 4)).Select(c => c.ToArray()).ToList();
        await AddPastAsync(db, socials, userId, start, today, courts, cancellationToken);
        return courts;
    }

    private static async Task AddPastAsync(
        TennisDbContext db, IQueryable<Social> socials, Guid userId, DateOnly start, DateOnly today,
        List<Appearance[]> courts, CancellationToken cancellationToken)
    {
        var uploads = db.PastResultsUploads.AsNoTracking()
            .Where(u => u.SavedAt != null && socials.Any(s => s.Id == u.SocialId));
        var results = await uploads.SelectMany(u => u.Results)
            .Where(r => r.PlayedOn >= start && r.PlayedOn <= today).ToListAsync(cancellationToken);
        if (results.Count == 0)
        {
            return;
        }

        // A sheet's spelling and unclaimed players' names are private. Use only the saved player choices.
        var linked = await (
            from upload in uploads
            from binding in upload.Players
            join player in db.Players on binding.PlayerId equals player.Id
            where player.UserId != null
            select new { binding.UploadId, binding.Name, player.Id, Display = player.Name, Yours = player.UserId == userId })
            .ToListAsync(cancellationToken);
        var names = linked.ToDictionary(b => (b.UploadId, PastResultNames.KeyOf(b.Name).ToUpperInvariant()));
        foreach (var row in results)
        {
            var places = new List<Appearance>();
            void Add(IEnumerable<string> team, int won, int lost)
            {
                foreach (var name in team)
                {
                    var member = names.GetValueOrDefault((row.UploadId, PastResultNames.KeyOf(name).ToUpperInvariant()));
                    places.Add(new Appearance(null, row.PlayedOn, row.Sheet == PastResultSheet.Singles, member?.Id, null,
                        places.Count + 1, member?.Display ?? SocialReply.ForgottenGuestName, member?.Yours ?? false, won, lost));
                }
            }

            Add(row.Home, row.HomeGames, row.AwayGames);
            Add(row.Away, row.AwayGames, row.HomeGames);
            courts.Add([.. places]);
        }
    }
}
