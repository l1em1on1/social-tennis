namespace SocialTennis.Api.Domain;

/// <summary>
/// When a Player is free on a day (#276): any time (neither end), or from
/// <see cref="From"/> to <see cref="To"/>, the same day.
/// </summary>
public readonly record struct FreeWindow(TimeOnly? From, TimeOnly? To)
{
    public static FreeWindow AnyTime => default;

    /// <summary>
    /// The time both windows share, or none if they don't overlap. Windows
    /// that only touch ("18:00–20:00" and "20:00–22:00") leave no time to play.
    /// </summary>
    public FreeWindow? Overlap(FreeWindow other)
    {
        if (From is not { } from || To is not { } to)
        {
            return other;
        }

        if (other.From is not { } otherFrom || other.To is not { } otherTo)
        {
            return this;
        }

        var start = from > otherFrom ? from : otherFrom;
        var end = to < otherTo ? to : otherTo;
        return start < end ? new FreeWindow(start, end) : null;
    }
}

/// <summary>
/// What a Player has said about their time in a Stage (#276; CONTEXT.md,
/// Availability): the days they picked, and their default times, which set
/// the time of a picked day that has none of its own (owner, 2026-11-29).
/// </summary>
/// <param name="Own">The days they picked: a window or any time of the day's own, or none for the default.</param>
/// <param name="Defaults">Their default time on each weekday; a weekday not listed is any time.</param>
public sealed record PlayerFreeTime(IReadOnlyDictionary<DateOnly, FreeWindow?> Own, IReadOnlyDictionary<Weekday, FreeWindow> Defaults)
{
    public static PlayerFreeTime Of(IEnumerable<AvailableDay> own, IEnumerable<DefaultTime> defaults) =>
        new(
            own.ToDictionary(d => d.Date, d => d.Times switch
            {
                DayTimes.Window => new FreeWindow(d.From, d.To),
                DayTimes.AnyTime => FreeWindow.AnyTime,
                _ => (FreeWindow?)null,
            }),
            defaults.ToDictionary(d => d.Weekday, d => new FreeWindow(d.From, d.To)));

    /// <summary>
    /// Whether they've picked any day. Until they do, no date can suit everyone in their Games: default
    /// times alone don't say a Player is free.
    /// </summary>
    public bool Given => Own.Count > 0;

    /// <summary>Their default time on a weekday: any time if they have none.</summary>
    public FreeWindow DefaultOn(Weekday weekday) => Defaults.TryGetValue(weekday, out var window) ? window : FreeWindow.AnyTime;

    /// <summary>What counts on a date: none if they didn't pick it, else its own time or the default for its weekday.</summary>
    public FreeWindow? On(DateOnly date) =>
        Own.TryGetValue(date, out var own) ? own ?? DefaultOn(Weekdays.Of(date)) : null;
}

/// <summary>The days that suit everyone in a Game (#9, #276).</summary>
public static class FreeTime
{
    /// <summary>
    /// The dates from <paramref name="first"/> to <paramref name="last"/> that every one
    /// of <paramref name="players"/> is free, with the time they all share. A date
    /// whose windows don't overlap isn't one. No Players, no dates.
    /// </summary>
    public static IReadOnlyList<(DateOnly Date, FreeWindow Window)> Shared(
        IReadOnlyCollection<PlayerFreeTime> players, DateOnly first, DateOnly last)
    {
        var shared = new List<(DateOnly, FreeWindow)>();
        if (players.Count == 0)
        {
            return shared;
        }

        for (var date = first; date <= last; date = date.AddDays(1))
        {
            FreeWindow? window = FreeWindow.AnyTime;
            foreach (var player in players)
            {
                window = player.On(date) is { } theirs ? window.Value.Overlap(theirs) : null;
                if (window is null)
                {
                    break;
                }
            }

            if (window is { } everyone)
            {
                shared.Add((date, everyone));
            }
        }

        return shared;
    }
}
