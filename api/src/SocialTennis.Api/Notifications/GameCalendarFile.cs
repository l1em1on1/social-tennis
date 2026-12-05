using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace SocialTennis.Api.Notifications;

/// <summary>What a Game's calendar file says: the same facts the web's "Add to calendar" route reads from the Game.</summary>
/// <param name="GameId">The Game, for the event's UID, so a calendar knows a second file is the same Game.</param>
/// <param name="Date">The agreed Date.</param>
/// <param name="StartTime">The agreed start time on the Club's clock; none for a Game arranged before start times.</param>
/// <param name="TimeZone">The Club's time zone (IANA), for the start time.</param>
/// <param name="SetsPerGame">1 or 3, for how long it lasts.</param>
/// <param name="Summary">The event's title: <see cref="GameCalendarFile.Summary"/>.</param>
/// <param name="Description">Its notes: <see cref="GameCalendarFile.Description"/>.</param>
/// <param name="Court">The Court, as its location; none when the Players noted none.</param>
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
/// A calendar file (RFC 5545) for one arranged Game (#9 part 3, #276), as the web makes it for "Add to calendar"
/// (<c>web/src/lib/calendar.ts</c> and the route <c>app/(app)/games/[gameId]/calendar/route.ts</c>): the two must say
/// the same, line for line, so a member who has both gets one event. Change one, change the other, and
/// <c>GameCalendarFileTests</c> with <c>e2e/calendar.spec.ts</c>.
/// </summary>
/// <remarks>
/// An event at its start time, an hour long for one set and two for best of three, or an all-day event on its agreed
/// Date for a Game arranged before start times. A start time is the Club's clock (ADR-0016), so the file gives it in
/// UTC, which every calendar shows in its own zone, with no time zone to describe. Lines end in CRLF and are folded
/// at 75 octets; text values escape backslashes, semicolons, commas and newlines.
/// </remarks>
public static partial class GameCalendarFile
{
    /// <summary>The media type it's sent as.</summary>
    public const string ContentType = "text/calendar";

    /// <summary>The file's name, as the web's route gives it: <c>game-2030-12-12.ics</c>.</summary>
    public static string FileName(DateOnly date) => $"game-{date:yyyy-MM-dd}.ics";

    /// <summary>The event's title, from each Side's Players' names: "Tennis: Una &amp; Wes v Vic &amp; Xan".</summary>
    public static string Summary(IReadOnlyList<IReadOnlyList<string>> sides) =>
        $"Tennis: {string.Join(" & ", sides[0])} v {string.Join(" & ", sides[1])}";

    /// <summary>Its notes: "Summer Ladder, Riverside Tennis Club. Division 1, Stage 2."</summary>
    public static string Description(string leagueName, string clubName, int division, int stageNumber) =>
        $"{leagueName}, {clubName}. Division {division}, Stage {stageNumber}.";

    /// <summary>The file, made at <paramref name="now"/> (its DTSTAMP).</summary>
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

    /// <summary>DTSTART and DTEND: at the start time for its length, or the whole day.</summary>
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

    /// <summary>An instant as a UTC date-time, to the second: 20301212T190000Z.</summary>
    private static string Utc(DateTimeOffset instant) =>
        instant.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);

    /// <summary>
    /// The instant a time on a date is reached where the Club is, worked out as the web's <c>instantOf</c> does, so
    /// the two agree on the days the clocks change: the wall-clock time read as UTC, less the zone's offset then. The
    /// offset is taken at a first guess and again at the result, so a time near a change takes the offset in force at
    /// it. A time the clocks skip as they go forward has no instant: it comes out at the later of the two readings,
    /// an hour on, as a clock that was set forward shows it.
    /// </summary>
    /// <remarks>
    /// Not <see cref="Domain.ClubCalendar.Instant"/>, the Socials' rule, which can read a time the clocks pass twice
    /// as the other of the two: the file must agree with the web's, not with the Socials.
    /// </remarks>
    private static DateTimeOffset InstantOf(DateOnly date, TimeOnly time, TimeZoneInfo zone)
    {
        // GetUtcOffset of an instant: how far the zone's clocks are ahead of UTC then (the web's offsetAt).
        var wall = new DateTimeOffset(date.Year, date.Month, date.Day, time.Hour, time.Minute, 0, TimeSpan.Zero);
        var guess = wall - zone.GetUtcOffset(wall);
        var instant = wall - zone.GetUtcOffset(guess);
        return instant + zone.GetUtcOffset(instant) == wall ? instant : (guess > instant ? guess : instant);
    }

    /// <summary>A text value, escaped: backslashes, semicolons, commas, and each newline as <c>\n</c>.</summary>
    private static string Text(string value) =>
        NewLine().Replace(value.Replace("\\", "\\\\").Replace(";", "\\;").Replace(",", "\\,"), "\\n");

    /// <summary>Folds a line longer than 75 octets: a CRLF and a space before each further part, never inside a character.</summary>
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
