using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A week's draw (#16, ADR-0038), as the routes that read it, make it, change it, and change its list share it. Its
/// rounds come from <see cref="SocialRounds"/>; its places follow the list (<see cref="SocialDraw.Follow"/>).
/// </summary>
internal static class SocialDrawing
{
    /// <summary>A draw as it's stored: its row, its places (place 1 first) and its games (round, then court).</summary>
    internal sealed record Stored(SocialDraw Draw, IReadOnlyList<SocialDrawPlace> Places, IReadOnlyList<SocialGame> Games);

    /// <summary>The week's draw, untracked; none if it hasn't been made.</summary>
    public static async Task<Stored?> ReadAsync(TennisDbContext db, Guid socialId, DateOnly date, CancellationToken cancellationToken)
    {
        var draw = await db.SocialDraws.AsNoTracking().SingleOrDefaultAsync(d => d.SocialId == socialId && d.Date == date, cancellationToken);
        if (draw is null)
        {
            return null;
        }

        var places = await db.SocialDrawPlaces.AsNoTracking()
            .Where(p => p.SocialId == socialId && p.Date == date)
            .OrderBy(p => p.Place)
            .ToListAsync(cancellationToken);
        var games = await db.SocialGames.AsNoTracking()
            .Where(g => g.SocialId == socialId && g.Date == date)
            .OrderBy(g => g.Round)
            .ThenBy(g => g.Court)
            .ToListAsync(cancellationToken);
        return new Stored(draw, places, games);
    }

    /// <summary>
    /// The draw as the week's answer gives it: each place by the name on the list that holds it, or empty, and against
    /// the list's places now, whether it's out of date, and who's now in or out.
    /// </summary>
    public static SocialSessionDraw View(Stored stored, SocialWeek week, SocialSessionList list)
    {
        var ins = list.Playing.Concat(list.Waiting).ToDictionary(e => e.Id);
        var holders = stored.Places.ToDictionary(p => p.Place, p => p.EntryId);

        SocialGamePlace PlaceOf(int place) =>
            holders.GetValueOrDefault(place) is { } id && ins.TryGetValue(id, out var entry)
                ? new SocialGamePlace(place, entry.Id, entry.PlayerId, entry.Name, entry.Guest, Empty: false)
                : new SocialGamePlace(place, null, null, null, Guest: false, Empty: true);

        IReadOnlyList<SocialGamePlace> Side(int first, int? second) => second is { } partner ? [PlaceOf(first), PlaceOf(partner)] : [PlaceOf(first)];

        // Each court by the name the week gives it now (#120): names aren't kept with the draw, so renaming a court needs
        // no new draw.
        var names = week.Settings.CourtNames;
        var rounds = stored.Games
            .GroupBy(g => g.Round)
            .Select(round => new SocialDrawRound(
                round.Key,
                week.Settings.StartTime.AddMinutes((round.Key - 1) * week.RoundMinutes),
                [.. round.Select(g => new SocialDrawGame(
                    g.Court, names.Of(g.Court), g.Singles, Side(g.Side1First, g.Side1Second), Side(g.Side2First, g.Side2Second)))]))
            .ToList();
        var draw = stored.Draw;
        var outOfDate = draw.OutOfDate(
            week.Settings,
            SocialDraw.RoundsOf(week.Settings.StartTime, week.Settings.EndTime, week.RoundMinutes),
            new SocialPlaces(list.Playing.Count, list.DoublesCourts, list.SinglesCourts),
            ins.Count);
        var held = stored.Places.Where(p => p.EntryId is not null).Select(p => p.EntryId!.Value).ToHashSet();
        return new SocialSessionDraw(
            draw.Format,
            draw.RiverStart,
            draw.Rounds,
            draw.DoublesCourts,
            draw.SinglesCourts,
            draw.MadeAt,
            rounds,
            outOfDate,
            outOfDate ? [.. list.Playing.Where(e => !held.Contains(e.Id))] : [],
            outOfDate ? [.. list.Waiting.Where(e => held.Contains(e.Id))] : []);
    }

    /// <summary>A Player's rounds in the draw: none if it isn't made, or they hold no place in it.</summary>
    public static IReadOnlyList<SocialPlayerRound> RoundsOf(SocialSessionDraw? draw, Guid playerId)
    {
        var rounds = new List<SocialPlayerRound>();
        foreach (var round in draw?.Rounds ?? [])
        {
            foreach (var game in round.Games)
            {
                foreach (var (side, other) in new[] { (game.Side1, game.Side2), (game.Side2, game.Side1) })
                {
                    if (side.FirstOrDefault(p => p.PlayerId == playerId) is { } own)
                    {
                        rounds.Add(new SocialPlayerRound(
                            round.Round,
                            round.StartTime,
                            game.Court,
                            game.CourtName,
                            game.Singles,
                            side.FirstOrDefault(p => p.Place != own.Place),
                            other));
                    }
                }
            }
        }

        return rounds;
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
            // A guest has no Player: their own Rating, and no Level. A Player's Level is the one in the Social's Club (#340),
            // none if they've left it since.
            .Select(r => new
            {
                r.Id,
                r.HappyToPlaySingles,
                r.GuestRating,
                Rating = (int?)r.Player!.Rating,
                Level = db.ClubMemberships
                    .Where(m => m.PlayerId == r.PlayerId && m.ClubId == social.ClubId)
                    .Select(m => m.Level)
                    .FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);
        var settings = week.Settings;
        var places = SocialPlaces.Of(settings.Singles, settings.Courts, [.. ins.Select(i => i.HappyToPlaySingles)]);
        if (places.Playing == 0)
        {
            return TypedResults.Problem(
                statusCode: StatusCodes.Status409Conflict,
                type: "too-few-to-draw",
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
        var rounds = SocialRounds.Draw(
            [.. placed.Select(p => new DrawEntrant(p.Rating ?? p.GuestRating ?? Player.DefaultRating, p.Level, p.HappyToPlaySingles))],
            shape);

        await db.SocialGames.Where(g => g.SocialId == social.Id && g.Date == week.Date).ExecuteDeleteAsync(cancellationToken);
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
        draw.Courts = settings.Courts;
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
        db.SocialGames.AddRange(rounds.SelectMany(round => round.Games.Select(game => new SocialGame
        {
            Id = Guid.NewGuid(),
            SocialId = social.Id,
            Date = week.Date,
            Round = round.Round,
            Court = game.Court,
            Side1First = game.Side1[0],
            Side1Second = game.Side1.Count > 1 ? game.Side1[1] : null,
            Side2First = game.Side2[0],
            Side2Second = game.Side2.Count > 1 ? game.Side2[1] : null,
        })));
        return null;
    }

    /// <summary>
    /// After a change to the week's list, already saved: the draw's places follow it (<see cref="SocialDraw.Follow"/>),
    /// so someone leaving hands theirs to the next one waiting, in every round. Nothing if no draw is made. Read and
    /// written past the change tracker, so it holds when one context deletes several accounts, as the retention job does.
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

    /// <summary>Why the draw can't be made now: as for replies, only while the week is open, before it starts.</summary>
    public static ProblemHttpResult? MakeClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Open => null,
            SocialSessionStatus.Upcoming => Refused("session-not-open", "This week isn't open yet, so there's nobody to draw."),
            SocialSessionStatus.Cancelled => Refused("session-off", "This week's social is off, so there's no draw to make."),
            _ => Refused("session-started", "This week's social has started, so the draw can't be made again. You can still swap names."),
        };

    /// <summary>Why the draw can't be taken away now: as making it, only while the week is open, before it starts.</summary>
    public static ProblemHttpResult? RemoveClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Open => null,
            SocialSessionStatus.Upcoming => Refused("session-not-open", "This week isn't open yet, so it has no draw to take away."),
            SocialSessionStatus.Cancelled => Refused("session-off", "This week's social is off, so its draw stays as it is."),
            _ => Refused("session-started", "This week's social has started, so its draw stays. You can still swap names."),
        };

    /// <summary>Why the draw can't change now: its manager swaps names until the week ends, on the night too.</summary>
    public static ProblemHttpResult? ChangeClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Cancelled => Refused("session-off", "This week's social is off, so its draw can't change."),
            SocialSessionStatus.Ended => Refused("session-ended", "This week's been played, so its draw stays as it was."),
            _ => null,
        };

    public static ProblemHttpResult NoDraw() => Refused("no-draw", "There's no draw yet. Make it first.");

    private static ProblemHttpResult Refused(string type, string title) =>
        TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, type: type, title: title);
}
