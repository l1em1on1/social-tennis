using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// A workbook has no game IDs. Compare both scored sides, regardless of team or partner order, each player by any of
/// their spellings: the name typed, the Player it's matched to, and a guest's own name beside the Player credited.
/// </summary>
internal static class PastResultsOverlap
{
    private sealed record Side(HashSet<string>[] Players, int Games)
    {
        public bool IsSameAs(Side other) =>
            Games == other.Games && Players.Length == other.Players.Length && (Matches(other.Players) || Matches(other.Players.Reverse()));

        private bool Matches(IEnumerable<HashSet<string>> others) => Players.Zip(others).All(pair => pair.First.Overlaps(pair.Second));
    }

    private sealed record Played(DateOnly Date, Side Home, Side Away)
    {
        public bool IsSameAs(Played other) =>
            Date == other.Date
            && ((Home.IsSameAs(other.Home) && Away.IsSameAs(other.Away)) || (Home.IsSameAs(other.Away) && Away.IsSameAs(other.Home)));
    }

    /// <summary>
    /// A matching score can come from any Social in the Club. Take them before looking, and hold them until the commit,
    /// in the order account deletion and guest credit do.
    /// </summary>
    public static async Task LockSocialsAsync(TennisDbContext db, Guid clubId, CancellationToken cancellationToken)
    {
        var socials = await db.Socials.Where(s => s.ClubId == clubId).OrderBy(s => s.Id).Select(s => s.Id).ToListAsync(cancellationToken);
        foreach (var id in socials)
        {
            await SocialLock.TakeAsync(db, id, cancellationToken);
        }
    }

    /// <summary>Whether another of the Club's files, or a Social, has one of the rows, whose names are matched as given.</summary>
    public static async Task<bool> FoundAsync(
        TennisDbContext db,
        Guid clubId,
        Guid? socialId,
        List<PastResult> rows,
        PastResultNames names,
        IReadOnlyCollection<(Guid PlayerId, string Name)> players,
        CancellationToken cancellationToken)
    {
        var incoming = rows.Select(row => PlayedIn(row, names)).ToLookup(game => game.Date);
        bool Has(Played game) => incoming[game.Date].Any(game.IsSameAs);

        var dates = incoming.Select(day => day.Key).ToArray();
        var others = await db.PastResultsUploads.AsNoTracking()
            .Where(u => u.ClubId == clubId && u.SavedAt != null && u.SocialId != socialId)
            .Select(u => new { Results = u.Results.Where(r => dates.Contains(r.PlayedOn)).ToList(), Players = u.Players.ToList() })
            .AsSplitQuery()
            .ToListAsync(cancellationToken);
        foreach (var other in others)
        {
            var matched = new PastResultNames(players, other.Players.Select(b => (b.Name, b.PlayerId)));
            if (other.Results.Exists(row => Has(PlayedIn(row, matched))))
            {
                return true;
            }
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
                PlayerId = place.PlayerId ?? place.CreditedPlayerId,
                Name = place.Player != null ? place.Player.Name : place.GuestName ?? "",
                Credit = place.CreditedPlayer != null ? place.CreditedPlayer.Name : null,
            }).ToListAsync(cancellationToken);

        return live.GroupBy(place => place.Id).Any(court =>
        {
            var score = court.First();
            HashSet<string>[] Team(bool home) =>
                [.. court.Where(p => p.Home == home).Select(p => Spellings(p.PlayerId, p.Credit is null ? [p.Name] : [p.Name, p.Credit]))];
            return Has(new Played(score.Date, new Side(Team(true), score.Side1Games!.Value), new Side(Team(false), score.Side2Games!.Value)));
        });
    }

    private static Played PlayedIn(PastResult row, PastResultNames names)
    {
        HashSet<string>[] Team(List<string> typed) => [.. typed.Select(name => Spellings(names.PlayerOf(name), [name]))];
        return new Played(row.PlayedOn, new Side(Team(row.Home), row.HomeGames), new Side(Team(row.Away), row.AwayGames));
    }

    private static HashSet<string> Spellings(Guid? playerId, IEnumerable<string> names)
    {
        var spellings = names.Select(PastResultNames.KeyOf).ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (playerId is { } id)
        {
            spellings.Add(id.ToString());
        }

        return spellings;
    }
}
