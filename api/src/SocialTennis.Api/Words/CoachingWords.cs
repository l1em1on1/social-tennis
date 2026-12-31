namespace SocialTennis.Api.Words;

public static class CoachingWords
{
    private const string Link = "See coaching";

    public static MessageWords WeekOff(string session, string club, DateOnly date) => new(
        $"{session} is off on {Written.Day(date)}",
        "Your coaching is off",
        [$"There's no {session} at {club} on {Written.Day(date)}."],
        Link);

    public static MessageWords WeekBackOn(string session, string club, DateOnly date, TimeOnly start, TimeOnly end) => new(
        $"{session} is back on: {Written.Day(date)}",
        "Your coaching is back on",
        [
            $"{session} at {club} was off on {Written.Day(date)}. Now it's on again, {Written.Times(start, end)}.",
            "The answer you gave still stands, so change it if you need to.",
        ],
        Link);
}
