namespace SocialTennis.Api.Validation;

/// <summary>The database checks a window's ends too (WindowCheck in TennisDbContext): change one with the other.</summary>
public static class TimeRules
{
    /// <summary>
    /// Null for any time, with neither end, and for a window with both, in whole minutes, the second after the first.
    /// </summary>
    public static string? WindowProblem(TimeOnly? from, TimeOnly? to) => (from, to) switch
    {
        (null, null) => null,
        (null, _) or (_, null) => "Give a window both a from and a to time, or neither for any time.",
        ({ } start, { } end) when !WholeMinutes(start) || !WholeMinutes(end) => WholeMinutesMessage,
        ({ } start, { } end) when start >= end => "A window ends after it starts, on the same day.",
        _ => null,
    };

    public static bool WholeMinutes(TimeOnly time) => time.Ticks % TimeSpan.TicksPerMinute == 0;

    public const string WholeMinutesMessage = "Give times in whole minutes, like 18:30.";
}
