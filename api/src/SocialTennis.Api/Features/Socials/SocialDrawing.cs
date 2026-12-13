using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A week's draw (ADR-0038), as the routes that read it, make it, change it, and change its list share it. Its
/// rounds come from <see cref="SocialRounds"/>; its places follow the list (<see cref="SocialDraw.Follow"/>).
/// </summary>
internal static class SocialDrawing
{
    /// <summary>A draw as it's stored: its row, its places (place 1 first), its games (round, then court), and who held each place in a round with a score.</summary>
    internal sealed record Stored(SocialDraw Draw, IReadOnlyList<SocialDrawPlace> Places, IReadOnlyList<SocialGame> Games, IReadOnlyList<Kept> KeptPlaces);

    /// <summary>Who held a place in a round with a score (<see cref="SocialRoundPlace"/>), by name: a Player's own, or a guest's.</summary>
    internal sealed record Kept(int Round, int Place, Guid? EntryId, Guid? PlayerId, string Name, bool Guest);

    /// <summary>Who is asking, for what the draw lets them do: whether they run the Social, and their Players in its Club.</summary>
    internal sealed record Caller(bool Runs, IReadOnlySet<Guid> PlayerIds);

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
    /// The draw as the week's answer gives it: each place by the name on the list that holds it, or empty, except in a
    /// round with a score, which keeps who played it; each game's score, and whether the caller may enter it; and
    /// against the list's places now, whether it's out of date, and who's now in or out.
    /// </summary>
    public static SocialSessionDraw View(
        Stored stored, SocialWeek week, IReadOnlyDictionary<Guid, Court> courts, SocialSessionList list, Caller caller)
    {
        var ins = list.Playing.Concat(list.Waiting).ToDictionary(e => e.Id);
        var holders = stored.Places.ToDictionary(p => p.Place, p => p.EntryId);
        var kept = stored.KeptPlaces.GroupBy(k => k.Round).ToDictionary(r => r.Key, r => r.ToDictionary(k => k.Place));

        static SocialGamePlace Empty(int place) => new(place, null, null, null, Guest: false, Empty: true);

        SocialGamePlace Now(int place) =>
            holders.GetValueOrDefault(place) is { } id && ins.TryGetValue(id, out var entry)
                ? new SocialGamePlace(place, entry.Id, entry.PlayerId, entry.Name, entry.Guest, Empty: false)
                : Empty(place);

        SocialGamePlace PlaceOf(int round, int place) =>
            !kept.TryGetValue(round, out var played) ? Now(place)
            : played.TryGetValue(place, out var held) ? new SocialGamePlace(place, held.EntryId, held.PlayerId, held.Name, held.Guest, Empty: false)
            : Empty(place);

        IReadOnlyList<SocialGamePlace> Side(int round, int first, int? second) =>
            second is { } partner ? [PlaceOf(round, first), PlaceOf(round, partner)] : [PlaceOf(round, first)];

        // Who holds a place now, or held it in a round, for a version of them: as HoldersAsync gives them, kept or now.
        Guid? NowKey(SocialDrawPlace place) =>
            place.EntryId is { } id ? HolderKey(id, ins.TryGetValue(id, out var entry) ? entry.PlayerId : null) : null;

        Guid? KeyOf(int round, SocialDrawPlace place) =>
            !kept.TryGetValue(round, out var played) ? NowKey(place)
            : played.TryGetValue(place.Place, out var held) ? HolderKey(held.EntryId, held.PlayerId)
            : null;

        var scoring = ScoringClosed(week) is null;

        // Each court by the Club's number for the week's court in that place now: the draw keeps places, not
        // courts, so a week that picks other courts, as many, needs no new draw.
        int? NumberOf(int court) => court >= 1 && court <= week.Courts.Count ? courts[week.Courts[court - 1]].Number : null;
        var rounds = stored.Games
            .GroupBy(g => g.Round)
            .Select(round =>
            {
                var scored = kept.ContainsKey(round.Key) || round.Any(g => g.Scored);
                return new SocialDrawRound(
                    round.Key,
                    week.Settings.StartTime.AddMinutes((round.Key - 1) * week.RoundMinutes),
                    [.. round.Select(g =>
                    {
                        var (side1, side2) = (Side(g.Round, g.Side1First, g.Side1Second), Side(g.Round, g.Side2First, g.Side2Second));
                        var theirs = side1.Concat(side2).Any(p => p.PlayerId is { } id && caller.PlayerIds.Contains(id));
                        return new SocialDrawGame(
                            g.Id, g.Court, NumberOf(g.Court), g.Singles, side1, side2, ScoreOf(g), scoring && (caller.Runs || theirs));
                    })],
                    scored,
                    // Who played each place, for a game added to it: someone who has left since is still there.
                    scored ? [.. stored.Places.Select(p => PlaceOf(round.Key, p.Place))] : [],
                    SocialDraw.PlacesVersion(stored.Places.Select(p => KeyOf(round.Key, p))));
            })
            .ToList();
        var places = stored.Places.Select(p => Now(p.Place)).ToList();
        var draw = stored.Draw;
        var outOfDate = draw.OutOfDate(
            week.Settings,
            week.Courts.Count,
            SocialDraw.RoundsOf(week.Settings.StartTime, week.Settings.EndTime, week.RoundMinutes),
            new SocialPlaces(list.Playing.Count, list.DoublesCourts, list.SinglesCourts),
            ins.Count);
        var held = stored.Places.Where(p => p.EntryId is not null).Select(p => p.EntryId!.Value).ToHashSet();
        var inDraw = places.Any(p => p.PlayerId is { } id && caller.PlayerIds.Contains(id));
        return new SocialSessionDraw(
            draw.Format,
            draw.RiverStart,
            draw.Rounds,
            draw.DoublesCourts,
            draw.SinglesCourts,
            draw.MadeAt,
            places,
            rounds,
            outOfDate,
            outOfDate ? [.. list.Playing.Where(e => !held.Contains(e.Id))] : [],
            outOfDate ? [.. list.Waiting.Where(e => held.Contains(e.Id))] : [],
            draw.Format == SocialFormat.UpAndDownTheRiver && scoring && (caller.Runs || inDraw),
            SocialDraw.PlacesVersion(stored.Places.Select(NowKey)));
    }

    private static SocialGameScore? ScoreOf(SocialGame game) =>
        game.Scored ? new SocialGameScore(game.Side1Games!.Value, game.Side2Games!.Value, game.Version) : null;

    /// <summary>A Player's rounds in the draw: none if it isn't made, or they hold no place in it.</summary>
    public static IReadOnlyList<SocialPlayerRound> RoundsOf(SocialSessionDraw? draw, Guid playerId)
    {
        var rounds = new List<SocialPlayerRound>();
        foreach (var round in draw?.Rounds ?? [])
        {
            foreach (var game in round.Games)
            {
                foreach (var (number, side, other) in new[] { (1, game.Side1, game.Side2), (2, game.Side2, game.Side1) })
                {
                    if (side.FirstOrDefault(p => p.PlayerId == playerId) is { } own)
                    {
                        rounds.Add(new SocialPlayerRound(
                            round.Round,
                            game.Id,
                            round.StartTime,
                            game.Court,
                            game.CourtNumber,
                            game.Singles,
                            number,
                            side.FirstOrDefault(p => p.Place != own.Place),
                            other,
                            game.Score,
                            game.CanScore));
                    }
                }
            }
        }

        return rounds;
    }

    /// <summary>
    /// Each place's holder as a name to draw: its Rating (a guest's own), Level and singles tick, in the order
    /// given; an empty place as <see cref="Nobody"/>. The one read of strength for the draw, made or carried on.
    /// </summary>
    public static async Task<List<DrawEntrant>> EntrantsAsync(TennisDbContext db, IReadOnlyList<Guid?> entryIds, CancellationToken cancellationToken)
    {
        var ids = entryIds.OfType<Guid>().ToList();
        var names = await db.SocialReplies.AsNoTracking()
            .Where(r => ids.Contains(r.Id))
            // A guest has no Player: their own Rating, and no Level. A Player's Level is the one in the Social's Club,
            // none if they've left it since.
            .Select(r => new
            {
                r.Id,
                r.HappyToPlaySingles,
                r.GuestRating,
                Rating = (int?)r.Player!.Rating,
                Level = db.ClubMemberships
                    .Where(m => m.PlayerId == r.PlayerId && db.Socials.Any(s => s.Id == r.SocialId && s.ClubId == m.ClubId))
                    .Select(m => m.Level)
                    .FirstOrDefault(),
            })
            .ToDictionaryAsync(r => r.Id, cancellationToken);
        return
        [
            .. entryIds.Select(id => id is { } entry && names.TryGetValue(entry, out var name)
                ? new DrawEntrant(name.Rating ?? name.GuestRating ?? Player.DefaultRating, name.Level, name.HappyToPlaySingles)
                : Nobody),
        ];
    }

    /// <summary>
    /// Makes the week's draw, or makes it again, from its places now: who is playing, in list order. Anything made
    /// before goes, its swaps with it; the list's order, and so the manager's moves on it, stay. A river drawn at random
    /// gets the week's seed, so it comes back the same.
    /// </summary>
    /// <returns>
    /// A refusal when the week has no court to play on, or nobody has a place yet; none once it's made, to be saved.
    /// </returns>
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
        if (week.Courts.Count == 0)
        {
            return Refusals.Conflict(
                RefusalCode.NoCourts,
                title: "This week has no court to play on, so there's nothing to draw. Pick one for it first.");
        }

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

    /// <summary>
    /// Up and down the river, after a score in a round, already saved: once every court of the river has a
    /// winner, and every place a game, the next round is worked out from them (<see cref="SocialRounds.RiverNext"/>).
    /// A next round with a score is left as it was played. One already worked out is worked out again only when the
    /// score changed a winner (<paramref name="winnerChanged"/>), so a manager's swaps in it stay otherwise; and goes if
    /// the round is no longer whole (a game added in place of two).
    /// </summary>
    public static async Task AdvanceRiverAsync(
        TennisDbContext db, SocialDraw draw, int round, bool winnerChanged, CancellationToken cancellationToken)
    {
        if (draw.Format != SocialFormat.UpAndDownTheRiver || round >= draw.Rounds)
        {
            return;
        }

        var week = db.SocialGames.Where(g => g.SocialId == draw.SocialId && g.Date == draw.Date);
        var games = await week.AsNoTracking().Where(g => g.Round <= round + 1).ToListAsync(cancellationToken);
        var next = games.Where(g => g.Round == round + 1).ToList();
        if (next.Any(g => g.Scored) || (next.Count > 0 && !winnerChanged))
        {
            return;
        }

        var holders = await db.SocialDrawPlaces.AsNoTracking()
            .Where(p => p.SocialId == draw.SocialId && p.Date == draw.Date)
            .OrderBy(p => p.Place)
            .Select(p => p.EntryId)
            .ToListAsync(cancellationToken);
        var played = Enumerable.Range(1, round)
            .Select(r => (IReadOnlyList<PlayedGame>)[.. games.Where(g => g.Round == r).OrderBy(g => g.Court).Select(PlayedOf)])
            .ToList();
        await week.Where(g => g.Round == round + 1).ExecuteDeleteAsync(cancellationToken);
        if (!Whole(draw, holders.Count, played[^1]))
        {
            return;
        }

        var shape = new DrawShape(draw.Format, draw.RiverStart, draw.Rounds, draw.DoublesCourts, draw.SinglesCourts, draw.Seed);
        var worked = SocialRounds.RiverNext(await EntrantsAsync(db, holders, cancellationToken), shape, played);
        db.SocialGames.AddRange(worked.Select(game => NewGame(draw.SocialId, draw.Date, round + 1, game.Court, game.Side1, game.Side2)));
        await db.SaveChangesAsync(cancellationToken);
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

    /// <summary>The river's courts: its doubles courts, or on a week of singles only, its singles courts.</summary>
    public static int RiverCourts(SocialDraw draw) => draw.DoublesCourts > 0 ? draw.DoublesCourts : draw.SinglesCourts;

    /// <summary>Whether a game is on a court of the river, and not the singles court beside it.</summary>
    public static bool InTheRiver(SocialDraw draw, int court) =>
        draw.Format == SocialFormat.UpAndDownTheRiver && court <= RiverCourts(draw);

    private static PlayedGame PlayedOf(SocialGame game)
    {
        var (side1, side2) = game.Sides();
        return new PlayedGame(game.Court, side1, side2, game.Winner is 1 or 2 ? game.Winner : null);
    }

    /// <summary>A round the next can come from: a winner on each court of the river, and every place in one game of it.</summary>
    private static bool Whole(SocialDraw draw, int places, IReadOnlyList<PlayedGame> round)
    {
        var courts = RiverCourts(draw);
        var river = round.Where(g => g.Court <= courts).ToList();
        var seated = round.SelectMany(g => g.Side1.Concat(g.Side2)).ToList();
        return river.Select(g => g.Court).Order().SequenceEqual(Enumerable.Range(1, courts))
            && river.All(g => g.Winner is 1 or 2)
            && seated.Count == places
            && seated.Distinct().Count() == places;
    }

    /// <summary>
    /// Why a game's score can't be entered now: only where the week keeps scores, during or after the session,
    /// and not on a week that's off. A Social that has ended keeps its weeks played, and their scores can still go in.
    /// </summary>
    public static ProblemHttpResult? ScoringClosed(SocialWeek week) => week.Status switch
    {
        SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "This week's social is off, so there's nothing to score."),
        _ when !week.KeepScores => Refusals.Conflict(RefusalCode.NoScores, "This week doesn't keep scores."),
        SocialSessionStatus.Started or SocialSessionStatus.Ended => null,
        _ => Refusals.Conflict(RefusalCode.SessionNotStarted, "This week hasn't started yet, so there's nothing to score."),
    };

    /// <summary>The caller's Players who are members of the Social's Club: who they may enter a score as.</summary>
    public static async Task<HashSet<Guid>> PlayersOfAsync(TennisDbContext db, Guid clubId, Guid userId, CancellationToken cancellationToken) =>
        [.. await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Active && m.Player.UserId == userId)
            .Select(m => m.PlayerId)
            .ToListAsync(cancellationToken)];

    /// <summary>Why the draw can't be made now: as for replies, only while the week is open, before it starts.</summary>
    public static ProblemHttpResult? MakeClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Open => null,
            SocialSessionStatus.Upcoming => Refusals.Conflict(RefusalCode.SessionNotOpen, "This week isn't open yet, so there's nobody to draw."),
            SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "This week's social is off, so there's no draw to make."),
            _ => Refusals.Conflict(RefusalCode.SessionStarted, "This week's social has started, so the draw can't be made again. You can still swap names."),
        };

    /// <summary>Why the draw can't be taken away now: as making it, only while the week is open, before it starts.</summary>
    public static ProblemHttpResult? RemoveClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Open => null,
            SocialSessionStatus.Upcoming => Refusals.Conflict(RefusalCode.SessionNotOpen, "This week isn't open yet, so it has no draw to take away."),
            SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "This week's social is off, so its draw stays as it is."),
            _ => Refusals.Conflict(RefusalCode.SessionStarted, "This week's social has started, so its draw stays. You can still swap names."),
        };

    /// <summary>Why the draw can't change now: its manager swaps names until the week ends, on the night too.</summary>
    public static ProblemHttpResult? ChangeClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "This week's social is off, so its draw can't change."),
            SocialSessionStatus.Ended => Refusals.Conflict(RefusalCode.SessionEnded, "This week's been played, so its draw stays as it was."),
            _ => null,
        };

    public static ProblemHttpResult NoDraw() => Refusals.Conflict(RefusalCode.NoDraw, "There's no draw yet. Make it first.");

    /// <summary>A level score on a court of the river: the winners go up a court, so a tie is settled on court.</summary>
    public const string LevelInTheRiver = "A river game can't end level: settle it on court, then put in the winning score.";

    /// <summary>Someone who sees the Social, but neither plays in the game nor runs it.</summary>
    public static ProblemHttpResult NotInGame() =>
        Refusals.Forbidden(
            RefusalCode.NotInGame,
            title: "Only someone in this game, or whoever runs the social, can put its score in.");
}
