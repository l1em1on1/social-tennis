using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>A week's draw as its answer shows it.</summary>
internal static partial class SocialDrawing
{
    /// <summary>Who is asking, for what the draw lets them do: whether they run the Social, and their Players in its Club.</summary>
    internal sealed record Caller(bool Runs, IReadOnlySet<Guid> PlayerIds);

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
}
