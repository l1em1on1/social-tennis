using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

internal static partial class SocialDrawing
{
    internal sealed record Stored(SocialDraw Draw, IReadOnlyList<SocialDrawPlace> Places, IReadOnlyList<SocialGame> Games, IReadOnlyList<Kept> KeptPlaces);

    internal sealed record Kept(int Round, int Place, Guid? EntryId, Guid? PlayerId, string Name, bool Guest, SocialResultCredit? Credit);

    /// <summary>The weakest, and no tick for singles.</summary>
    private static readonly DrawEntrant Nobody = new(0, null, false);

    /// <summary>One command if no week has a draw, four however many have.</summary>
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
                Credit = k.CreditedPlayer == null ? null : new SocialResultCredit(k.CreditedPlayer.Id, k.CreditedPlayer.Name),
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
                    k.Round, k.Place, k.EntryId, k.PlayerId, k.PlayerName ?? k.GuestName ?? SocialReply.ForgottenGuestName, k.PlayerId is null, k.Credit))]));
    }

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

    /// <summary>A river drawn at random gets the week's seed, so it comes back the same.</summary>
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
    /// Save the change first. Read and written past the change tracker, so it holds when one context deletes several
    /// accounts, as the retention job does.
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
    /// The Player first: taking someone off after their round was kept deletes their id on the list, and the round's
    /// version mustn't change while who played it hasn't.
    /// </summary>
    public static Guid? HolderKey(Guid? entryId, Guid? playerId) => playerId ?? entryId;

    /// <summary>A place nobody holds isn't there.</summary>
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
    /// The Player, or a guest's name, is kept as well as the name's id, since taking someone off deletes that. Added to
    /// the context, to save with the score.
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

    public static async Task<HashSet<Guid>> PlayersOfAsync(TennisDbContext db, Guid clubId, Guid userId, CancellationToken cancellationToken) =>
        [.. await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId && m.Player.UserId == userId)
            .Select(m => m.PlayerId)
            .ToListAsync(cancellationToken)];
}
