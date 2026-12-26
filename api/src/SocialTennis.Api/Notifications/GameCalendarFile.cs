using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace SocialTennis.Api.Notifications;

public sealed record GameCalendarEvent(
    Guid GameId,
    DateOnly Date,
    TimeOnly? StartTime,
    string TimeZone,
    int SetsPerGame,
    string Summary,
    string Description,
    string? Court);

/// <summary>
/// RFC 5545. Must match the web's file line for line (web/src/lib/calendar.ts), so a member who has both gets one
/// event: change one, change the other, and GameCalendarFileTests with e2e/calendar.spec.ts.
/// </summary>
public static partial class GameCalendarFile
{
    public const string ContentType = "text/calendar";

    public static string FileName(DateOnly date) => $"game-{date:yyyy-MM-dd}.ics";

    public static string Summary(IReadOnlyList<IReadOnlyList<string>> sides) =>
        $"Tennis: {string.Join(" & ", sides[0])} v {string.Join(" & ", sides[1])}";

    public static string Description(string leagueName, string clubName, int division, int stageNumber) =>
        $"{leagueName}, {clubName}. Division {division}, Stage {stageNumber}.";

    public static string Write(GameCalendarEvent game, DateTimeOffset now)
    {
        string[] lines =
        [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Hits & Giggles//Tennis leagues//EN",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "BEGIN:VEVENT",
            $"UID:{game.GameId}@hitsandgiggles",
            $"DTSTAMP:{Utc(now)}",
            .. When(game),
            $"SUMMARY:{Text(game.Summary)}",
            .. string.IsNullOrEmpty(game.Court) ? Array.Empty<string>() : [$"LOCATION:{Text(game.Court)}"],
            $"DESCRIPTION:{Text(game.Description)}",
            "END:VEVENT",
            "END:VCALENDAR",
        ];
        return string.Join("\r\n", lines.Select(Fold)) + "\r\n";
    }

    private static string[] When(GameCalendarEvent game)
    {
        if (game.StartTime is not { } startTime)
        {
            return [$"DTSTART;VALUE=DATE:{game.Date:yyyyMMdd}", $"DTEND;VALUE=DATE:{game.Date.AddDays(1):yyyyMMdd}"];
        }

        var start = InstantOf(game.Date, startTime, TimeZoneInfo.FindSystemTimeZoneById(game.TimeZone));
        var minutes = game.SetsPerGame >= 3 ? 120 : 60;
        return [$"DTSTART:{Utc(start)}", $"DTEND:{Utc(start.AddMinutes(minutes))}"];
    }

    private static string Utc(DateTimeOffset instant) =>
        instant.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);

    /// <summary>
    /// As the web's instantOf, not <see cref="Domain.ClubCalendar.Instant"/>, which can read a time the clocks pass
    /// twice as the other of the two. The offset is taken at a first guess and again at the result, so a time near a
    /// clock change takes the one in force at it.
    /// </summary>
    private static DateTimeOffset InstantOf(DateOnly date, TimeOnly time, TimeZoneInfo zone)
    {
        var wall = new DateTimeOffset(date.Year, date.Month, date.Day, time.Hour, time.Minute, 0, TimeSpan.Zero);
        var guess = wall - zone.GetUtcOffset(wall);
        var instant = wall - zone.GetUtcOffset(guess);
        return instant + zone.GetUtcOffset(instant) == wall ? instant : (guess > instant ? guess : instant);
    }

    private static string Text(string value) =>
        NewLine().Replace(value.Replace("\\", "\\\\").Replace(";", "\\;").Replace(",", "\\,"), "\\n");

    /// <summary>At 75 octets, never inside a character.</summary>
    private static string Fold(string line)
    {
        var parts = new List<string>();
        var current = new StringBuilder();
        var octets = 0;
        foreach (var character in line.EnumerateRunes())
        {
            var limit = parts.Count == 0 ? 75 : 74;
            if (octets + character.Utf8SequenceLength > limit)
            {
                parts.Add(current.ToString());
                current.Clear();
                octets = 0;
            }

            current.Append(character.ToString());
            octets += character.Utf8SequenceLength;
        }

        parts.Add(current.ToString());
        return string.Join("\r\n ", parts);
    }

    [GeneratedRegex(@"\r?\n")]
    private static partial Regex NewLine();
}
