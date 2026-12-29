using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>A workbook has no game IDs. Compare both scored sides, regardless of team or partner order.</summary>
internal static class PastResultsOverlap
{
    public static async Task<bool> FoundAsync(
        TennisDbContext db, Guid clubId, Guid? socialId, List<PastResult> rows, CancellationToken cancellationToken)
    {
        var dates = rows.Select(r => r.PlayedOn).Distinct().ToArray();
        var other = await (
            from upload in db.PastResultsUploads
            where upload.ClubId == clubId && upload.SavedAt != null && upload.SocialId != socialId
            from row in upload.Results
            where dates.Contains(row.PlayedOn)
            select row).AsNoTracking().ToListAsync(cancellationToken);
        var incoming = rows.Select(Key).ToHashSet();
        if (other.Any(row => incoming.Contains(Key(row))))
        {
            return true;
        }

        var live = await (
            from game in db.SocialGames
            where game.Draw.Session.Social.ClubId == clubId && dates.Contains(game.Date) && game.Side1Games != null
            join place in db.SocialRoundPlaces
                on new { game.SocialId, game.Date, game.Round } equals new { place.SocialId, place.Date, place.Round }
            let home = place.Place == game.Side1First || place.Place == game.Side1Second
            where home || place.Place == game.Side2First || place.Place == game.Side2Second
            select new
            {
                game.Id,
                game.Date,
                game.Side1Games,
                game.Side2Games,
                Home = home,
                Name = place.Player != null ? place.Player.Name : place.GuestName ?? "",
                Credit = place.CreditedPlayer != null ? place.CreditedPlayer.Name : null,
            }).ToListAsync(cancellationToken);

        foreach (var court in live.GroupBy(p => p.Id))
        {
            var score = court.First();
            // A sheet can use either spelling independently for each credited guest.
            // A court has at most four places, so at most sixteen combinations.
            var home = Teams(court.Where(p => p.Home).Select(p => new Identity(p.Name, p.Credit)));
            var away = Teams(court.Where(p => !p.Home).Select(p => new Identity(p.Name, p.Credit)));
            var candidates =
                from first in home
                from second in away
                select new PastResult
                {
                    PlayedOn = score.Date,
                    Home = first,
                    Away = second,
                    HomeGames = score.Side1Games!.Value,
                    AwayGames = score.Side2Games!.Value,
                };
            if (candidates.Any(row => incoming.Contains(Key(row))))
            {
                return true;
            }
        }

        return false;
    }

    private sealed record Identity(string Name, string? Credit);

    private static List<List<string>> Teams(IEnumerable<Identity> places)
    {
        List<List<string>> teams = [[]];
        foreach (var (name, credit) in places)
        {
            var next = new List<List<string>>();
            foreach (var team in teams)
            {
                next.Add([.. team, name]);
                if (credit != null)
                {
                    next.Add([.. team, credit]);
                }
            }

            teams = next;
        }

        return teams;
    }

    private static (DateOnly Date, string First, string Second) Key(PastResult row)
    {
        static string Side(IEnumerable<string> team, int games) =>
            games + ":" + string.Join('\0', team.Select(n => PastResultNames.KeyOf(n).ToUpperInvariant()).Order(StringComparer.Ordinal));

        var home = Side(row.Home, row.HomeGames);
        var away = Side(row.Away, row.AwayGames);
        return string.CompareOrdinal(home, away) < 0 ? (row.PlayedOn, home, away) : (row.PlayedOn, away, home);
    }
}
