using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A week's draw (ADR-0038), as the routes that read it, make it, change it, and change its list share it. Its
/// rounds come from <see cref="SocialRounds"/>; its places follow the list (<see cref="SocialDraw.Follow"/>).
/// </summary>
internal static partial class SocialDrawing
{
    /// <summary>A draw as it's stored: its row, its places (place 1 first), its games (round, then court), and who held each place in a round with a score.</summary>
    internal sealed record Stored(SocialDraw Draw, IReadOnlyList<SocialDrawPlace> Places, IReadOnlyList<SocialGame> Games, IReadOnlyList<Kept> KeptPlaces);

    /// <summary>Who held a place in a round with a score (<see cref="SocialRoundPlace"/>), by name: a Player's own, or a guest's.</summary>
    internal sealed record Kept(int Round, int Place, Guid? EntryId, Guid? PlayerId, string Name, bool Guest);

    /// <summary>An empty place's strength in the river's next round: the weakest, and no tick for singles.</summary>
    private static readonly DrawEntrant Nobody = new(0, null, false);

    /// <summary>
    /// The draws of these Socials' weeks on these dates, untracked, by week: none for a week whose draw hasn't been
    /// made. One command if none has, four however many have.
    /// </summary>
    public static async Task<IReadOnlyDictionary<(Guid SocialId, DateOnly Date), Stored>> ReadAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> socialIds, IReadOnlyCollection<DateOnly> dates, CancellationToken cancellationToken)
    {
        var draws = await db.SocialDraws.AsNoTracking()
            .Where(d => socialIds.Contains(d.SocialId) && dates.Contains(d.Date))
            .ToListAsync(cancellationToken);
        if (draws.Count == 0)
        {
            return new Dictionary<(Guid, DateOnly), Stored>();
        }

        var places = (await db.SocialDrawPlaces.AsNoTracking()
            .Where(p => socialIds.Contains(p.SocialId) && dates.Contains(p.Date))
            .OrderBy(p => p.Place)
            .ToListAsync(cancellationToken))
            .ToLookup(p => (p.SocialId, p.Date));
        var games = (await db.SocialGames.AsNoTracking()
            .Where(g => socialIds.Contains(g.SocialId) && dates.Contains(g.Date))
            .OrderBy(g => g.Round)
            .ThenBy(g => g.Court)
            .ToListAsync(cancellationToken))
            .ToLookup(g => (g.SocialId, g.Date));
        var kept = (await db.SocialRoundPlaces.AsNoTracking()
            .Where(k => socialIds.Contains(k.SocialId) && dates.Contains(k.Date))
            .Select(k => new
            {
                k.SocialId,
                k.Date,
                k.Round,
                k.Place,
                k.EntryId,
                k.PlayerId,
                PlayerName = k.Player != null ? k.Player.Name : null,
                k.GuestName,
            })
            .ToListAsync(cancellationToken))
            .ToLookup(k => (k.SocialId, k.Date));
        return draws.ToDictionary(
            d => (d.SocialId, d.Date),
            d => new Stored(
                d,
                [.. places[(d.SocialId, d.Date)]],
                [.. games[(d.SocialId, d.Date)]],
                [.. kept[(d.SocialId, d.Date)].Select(k => new Kept(
                    k.Round, k.Place, k.EntryId, k.PlayerId, k.PlayerName ?? k.GuestName ?? SocialReply.ForgottenGuestName, k.PlayerId is null))]));
    }

    /// <summary>
    /// Each place's holder as a name to draw: its Rating and Level as the list reads them (<see cref="SocialList.Name"/>),
    /// and its singles tick, in the order given; an empty place as <see cref="Nobody"/>. The one read of strength for
    /// the draw, made or carried on.
    /// </summary>
    public static async Task<List<DrawEntrant>> EntrantsAsync(TennisDbContext db, IReadOnlyList<Guid?> entryIds, CancellationToken cancellationToken)
    {
        var names = await SocialList.ByIdAsync(db, [.. entryIds.OfType<Guid>()], cancellationToken);
        return
        [
            .. entryIds.Select(id => id is { } entry && names.TryGetValue(entry, out var name)
                ? new DrawEntrant(name.Rating, name.Level, name.HappyToPlaySingles)
                : Nobody),
        ];
    }

    /// <summary>
    /// Makes the week's draw, or makes it again, from its places now: who is playing, in list order. Anything made
    /// before goes, its swaps with it; the list's order, and so the manager's moves on it, stay. A river drawn at random
    /// gets the week's seed, so it comes back the same.
    /// </summary>
    /// <returns>A refusal when nobody has a place yet; none once it's made, to be saved.</returns>
    public static async Task<ProblemHttpResult?> MakeAsync(
        TennisDbContext db, Social social, SocialWeek week, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var ins = await db.SocialReplies.AsNoTracking()
            .Where(r => r.SocialId == social.Id && r.Date == week.Date && r.Answer == SocialAnswer.In)
            .OrderBy(r => r.Position)
            .ThenBy(r => r.RepliedAt)
            .ThenBy(r => r.Id)
            .Select(r => new { r.Id, r.HappyToPlaySingles })
            .ToListAsync(cancellationToken);
        var settings = week.Settings;
        var places = SocialPlaces.Of(settings.Singles, week.Courts.Count, [.. ins.Select(i => i.HappyToPlaySingles)]);
        if (places.Playing == 0)
        {
            return Refusals.Conflict(
                RefusalCode.TooFewToDraw,
                title: "There aren't enough in for a court yet, so there's nothing to draw.");
        }

        var placed = ins.Take(places.Playing).ToList();
        var shape = new DrawShape(
            settings.Format,
            settings.RiverStart,
            SocialDraw.RoundsOf(settings.StartTime, settings.EndTime, week.RoundMinutes),
            places.DoublesCourts,
            places.SinglesCourts,
            SocialDraw.SeedOf(social.Id, week.Date));
        var rounds = SocialRounds.Draw(await EntrantsAsync(db, [.. placed.Select(p => (Guid?)p.Id)], cancellationToken), shape);

        // Made only before the week starts, so nothing has a score yet; whatever was kept goes with the rest.
        await db.SocialGames.Where(g => g.SocialId == social.Id && g.Date == week.Date).ExecuteDeleteAsync(cancellationToken);
        await db.SocialRoundPlaces.Where(k => k.SocialId == social.Id && k.Date == week.Date).ExecuteDeleteAsync(cancellationToken);
        await db.SocialDrawPlaces.Where(p => p.SocialId == social.Id && p.Date == week.Date).ExecuteDeleteAsync(cancellationToken);
        var draw = await db.SocialDraws.SingleOrDefaultAsync(d => d.SocialId == social.Id && d.Date == week.Date, cancellationToken);
        if (draw is null)
        {
            draw = new SocialDraw { SocialId = social.Id, Date = week.Date };
            db.SocialDraws.Add(draw);
        }

        draw.Format = shape.Format;
        draw.RiverStart = shape.RiverStart;
        draw.Rounds = shape.Rounds;
        draw.Courts = week.Courts.Count;
        draw.Singles = settings.Singles;
        draw.DoublesCourts = shape.DoublesCourts;
        draw.SinglesCourts = shape.SinglesCourts;
        draw.Seed = shape.Seed;
        draw.MadeAt = now;
        db.SocialDrawPlaces.AddRange(placed.Select((p, i) => new SocialDrawPlace
        {
            SocialId = social.Id,
            Date = week.Date,
            Place = i + 1,
            EntryId = p.Id,
        }));
        db.SocialGames.AddRange(rounds.SelectMany(round => round.Games.Select(game =>
            NewGame(social.Id, week.Date, round.Round, game.Court, game.Side1, game.Side2))));
        return null;
    }

    /// <summary>
    /// After a change to the week's list, already saved: the draw's places follow it (<see cref="SocialDraw.Follow"/>),
    /// so someone leaving hands theirs to the next one waiting, and someone new fills a place left empty, in every
    /// round still to score; a round with a score keeps who played it (<see cref="KeepRoundAsync"/>). Nothing if no draw
    /// is made. Read and written past the change tracker, so it holds when one context deletes several accounts, as the
    /// retention job does.
    /// </summary>
    public static async Task FollowAsync(TennisDbContext db, Guid socialId, DateOnly date, CancellationToken cancellationToken)
    {
        var places = await db.SocialDrawPlaces.AsNoTracking()
            .Where(p => p.SocialId == socialId && p.Date == date)
            .OrderBy(p => p.Place)
            .Select(p => new { p.Place, p.EntryId })
            .ToListAsync(cancellationToken);
        if (places.Count == 0)
        {
            return;
        }

        var ins = await db.SocialReplies.AsNoTracking()
            .Where(r => r.SocialId == socialId && r.Date == date && r.Answer == SocialAnswer.In)
            .OrderBy(r => r.Position)
            .ThenBy(r => r.RepliedAt)
            .ThenBy(r => r.Id)
            .Select(r => r.Id)
            .ToListAsync(cancellationToken);
        var next = SocialDraw.Follow([.. places.Select(p => p.EntryId)], ins);
        var changed = places.Where((p, i) => p.EntryId != next[i]).Select(p => p.Place).ToList();
        if (changed.Count == 0)
        {
            return;
        }

        // Emptied first, then filled, so no name is in two places at once (a unique index).
        var week = db.SocialDrawPlaces.Where(p => p.SocialId == socialId && p.Date == date);
        await week.Where(p => changed.Contains(p.Place)).ExecuteUpdateAsync(set => set.SetProperty(p => p.EntryId, (Guid?)null), cancellationToken);
        foreach (var place in changed)
        {
            if (next[place - 1] is { } holder)
            {
                await week.Where(p => p.Place == place).ExecuteUpdateAsync(set => set.SetProperty(p => p.EntryId, (Guid?)holder), cancellationToken);
            }
        }
    }

    /// <summary>
    /// Who a place's holder is, for a version of a round's places (<see cref="SocialDraw.PlacesVersion"/>): their Player,
    /// or a guest's name's id on the list. The Player stays when someone is taken off after their round was kept, so the
    /// round's version doesn't change while who played it hasn't; a guest taken off then does change it.
    /// </summary>
    public static Guid? HolderKey(Guid? entryId, Guid? playerId) => playerId ?? entryId;

    /// <summary>
    /// Who holds each place in a round, by place: those who played it once it has a score, or who hold the places now.
    /// A place nobody holds isn't there.
    /// </summary>
    public static async Task<Dictionary<int, (Guid? EntryId, Guid? PlayerId)>> HoldersAsync(
        TennisDbContext db, Guid socialId, DateOnly date, int round, CancellationToken cancellationToken)
    {
        var kept = await db.SocialRoundPlaces.AsNoTracking()
            .Where(k => k.SocialId == socialId && k.Date == date && k.Round == round)
            .Select(k => new { k.Place, k.EntryId, k.PlayerId })
            .ToListAsync(cancellationToken);
        if (kept.Count > 0)
        {
            return kept.ToDictionary(k => k.Place, k => (k.EntryId, k.PlayerId));
        }

        var now = await db.SocialDrawPlaces.AsNoTracking()
            .Where(p => p.SocialId == socialId && p.Date == date && p.EntryId != null)
            .Select(p => new { p.Place, p.EntryId, p.Entry!.PlayerId })
            .ToListAsync(cancellationToken);
        return now.ToDictionary(p => p.Place, p => (p.EntryId, p.PlayerId));
    }

    /// <summary>
    /// A round's first score: its names are kept as they hold its places now, so a change to the list after it
    /// leaves it as it was played. The Player, or a guest's name, is kept as well as the name's id, since taking someone
    /// off deletes that. Nothing if it's kept already. Added to the context, to save with the score.
    /// </summary>
    public static async Task KeepRoundAsync(TennisDbContext db, Guid socialId, DateOnly date, int round, CancellationToken cancellationToken)
    {
        if (await db.SocialRoundPlaces.AnyAsync(k => k.SocialId == socialId && k.Date == date && k.Round == round, cancellationToken))
        {
            return;
        }

        var held = await db.SocialDrawPlaces.AsNoTracking()
            .Where(p => p.SocialId == socialId && p.Date == date && p.EntryId != null)
            .Select(p => new { p.Place, p.EntryId, p.Entry!.PlayerId, p.Entry.GuestName })
            .ToListAsync(cancellationToken);
        db.SocialRoundPlaces.AddRange(held.Select(h => new SocialRoundPlace
        {
            SocialId = socialId,
            Date = date,
            Round = round,
            Place = h.Place,
            EntryId = h.EntryId,
            PlayerId = h.PlayerId,
            GuestName = h.GuestName,
        }));
    }

    /// <summary>A game for the draw, from its court and its sides' places.</summary>
    public static SocialGame NewGame(Guid socialId, DateOnly date, int round, int court, IReadOnlyList<int> side1, IReadOnlyList<int> side2) => new()
    {
        Id = Guid.NewGuid(),
        SocialId = socialId,
        Date = date,
        Round = round,
        Court = court,
        Side1First = side1[0],
        Side1Second = side1.Count > 1 ? side1[1] : null,
        Side2First = side2[0],
        Side2Second = side2.Count > 1 ? side2[1] : null,
    };

    /// <summary>The caller's Players who are members of the Social's Club: who they may enter a score as.</summary>
    public static async Task<HashSet<Guid>> PlayersOfAsync(TennisDbContext db, Guid clubId, Guid userId, CancellationToken cancellationToken) =>
        [.. await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Active && m.Player.UserId == userId)
            .Select(m => m.PlayerId)
            .ToListAsync(cancellationToken)];
}
