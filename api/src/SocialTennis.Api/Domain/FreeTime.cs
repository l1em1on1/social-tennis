namespace SocialTennis.Api.Domain;

/// <summary>Any time, with neither end.</summary>
public readonly record struct FreeWindow(TimeOnly? From, TimeOnly? To)
{
    public static FreeWindow AnyTime => default;

    /// <summary>Windows that only touch leave no time to play.</summary>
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

/// <summary>A null in Own is the default. A weekday not in Defaults is any time.</summary>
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
    /// Until they've picked a day, no date can suit everyone in their Games: default times alone don't say a Player is
    /// free.
    /// </summary>
    public bool Given => Own.Count > 0;

    public FreeWindow DefaultOn(Weekday weekday) => Defaults.TryGetValue(weekday, out var window) ? window : FreeWindow.AnyTime;

    public FreeWindow? On(DateOnly date) =>
        Own.TryGetValue(date, out var own) ? own ?? DefaultOn(Weekdays.Of(date)) : null;
}

public static class FreeTime
{
    /// <summary>A date whose windows don't overlap isn't one. No Players, no dates.</summary>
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
