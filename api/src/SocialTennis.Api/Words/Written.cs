using System.Globalization;

namespace SocialTennis.Api.Words;

/// <summary>Dates, times and names, as every message writes them.</summary>
public static class Written
{
    public static string Day(DateOnly date) => date.ToString("ddd d MMM", CultureInfo.InvariantCulture);

    public static string When(DateOnly date, TimeOnly? startTime) =>
        startTime is { } time ? $"{Day(date)}, {time:HH\\:mm}" : Day(date);

    public static string When(DateTimeOffset localMoment) => localMoment.ToString("ddd d MMM, HH:mm", CultureInfo.InvariantCulture);

    public static string Times(TimeOnly startTime, TimeOnly endTime) => $"{startTime:HH\\:mm}–{endTime:HH\\:mm}";

    /// <summary>"Ann is", "Ann and Bob are" or "Ann, Bob and Cat are".</summary>
    public static string Are(IReadOnlyList<string> names) =>
        names.Count == 1 ? $"{names[0]} is" : $"{string.Join(", ", names.SkipLast(1))} and {names[^1]} are";
}
