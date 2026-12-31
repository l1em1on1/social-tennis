using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Words;

public static class SocialWords
{
    private const string SeeWeek = "See the week";

    public static MessageWords Invited(string player, string social, string club, Weekday weekday, TimeOnly start, TimeOnly end) => new(
        $"You're invited to {social}",
        "You're invited to a social",
        [
            $"{player} is invited to {social} at {club}.",
            $"{weekday}s, {Written.Times(start, end)}",
            "Say you're in for the weeks you can play.",
        ],
        "See the social");

    public static MessageWords NewSocial(string social, string club, DateOnly firstDate) => new(
        $"New social: {social}, from {Written.Day(firstDate)}",
        "Your club has a new social",
        [SeeTheTimes(club), "Follow it on its page to hear when each new week opens."],
        SeeWeek);

    public static MessageWords WeekOpen(string social, string club, DateOnly date) => new(
        $"{social} is open for replies: {Written.Day(date)}", "A week of a social is open for replies", [SeeTheTimes(club)], SeeWeek);

    public static MessageWords WeekOff(string social, string club, DateOnly date) => new(
        $"{social} is off on {Written.Day(date)}",
        "A week of your social is off",
        [$"{social} at {club} won't be played on {Written.Day(date)}.", "Its list stays as it is, in case it's back on."],
        SeeWeek);

    /// <summary>It says its times: they could have changed while it was off, when nobody is told.</summary>
    public static MessageWords WeekBackOn(string social, string club, DateOnly date, TimeOnly start, TimeOnly end) => new(
        $"{social} is back on: {Written.Day(date)}",
        "A week of your social is back on",
        [
            $"{social} at {club} was off on {Written.Day(date)}. Now it's on again, {Written.Times(start, end)}.",
            "The list is as it was, so check you can still play.",
        ],
        SeeWeek);

    public static MessageWords WeekMoved(string social, string club, DateOnly date, TimeOnly start, TimeOnly end) => new(
        $"{social} has a new time: {Written.Day(date)}, {Written.Times(start, end)}",
        "A week of your social has a new time",
        [
            $"{social} at {club} is now {Written.Times(start, end)} on {Written.Day(date)}.",
            "Check you can still play, and change your answer if you can't.",
        ],
        SeeWeek);

    /// <summary>Kept as worded, so it says nothing that stops being true when the draw is removed or the times change.</summary>
    public static MessageWords PlayersWanted(string social, string club, DateOnly date, bool drawn) => new(
        $"{social} needs players: {Written.Day(date)}",
        "A social needs players",
        [
            $"Can you play? {SeeTheTimes(club)}",
            .. drawn ? ["While there's a draw, you wait until whoever runs it gives you a place."] : Array.Empty<string>(),
        ],
        SeeWeek);

    public static MessageWords TakenOff(string player, string social, string club, DateOnly date) => new(
        $"You're off the list for {social}: {Written.Day(date)}",
        "You've been taken off a social's list",
        [$"A manager took {player} off the list at {club}.", "Not sure why? Have a word with whoever runs it."],
        SeeWeek);

    public static MessageWords PlaceGiven(
        IReadOnlyList<string> players, string social, string club, DateOnly date, TimeOnly start, TimeOnly end, bool canStillReply) => new(
        $"You're playing at {social}: {Written.Day(date)}",
        "You've got a place at a social",
        [
            $"{Written.Are(players)} in the draw at {club}, {Written.Times(start, end)}.",
            .. canStillReply ? ["Can't make it now? Say you're out, so someone else can play."] : Array.Empty<string>(),
        ],
        SeeWeek);

    public static MessageWords PlaceLost(IReadOnlyList<string> players, string social, string club, DateOnly date) => new(
        $"You're back on the waiting list for {social}: {Written.Day(date)}",
        "You're back on a social's waiting list",
        [
            $"The draw at {club} has changed, and {Written.Are(players)} waiting for a place again.",
            "Sorry about that! We'll tell you if you get one.",
        ],
        SeeWeek);

    public static MessageWords ShortOfPlayers(string social, DateOnly date, IReadOnlyList<string> why) => new(
        $"{social} is short of players: {Written.Day(date)}", "A social you run is short of players", why, SeeWeek);

    public static IReadOnlyList<string> CourtsToFill(string club, int missing, bool onlyForSingles, int courts)
    {
        var players = missing == 1 ? "One more player" : $"{missing} more players";
        var singles = onlyForSingles ? ", happy to play singles," : "";
        return [$"Someone's off the list at {club}. {players}{singles} would fill the {(courts == 1 ? "court" : "courts")} again."];
    }

    public static IReadOnlyList<string> EmptyPlaces(string club, int empty, bool someoneWaits) =>
    [
        empty == 1 ? $"There's an empty place in the draw at {club}." : $"There are {empty} empty places in the draw at {club}.",
        someoneWaits ? "Someone's waiting, so you can give it to them." : "Nobody's waiting, so you'll need to find someone.",
    ];

    /// <summary>In place of the times, so the message stays true when they change.</summary>
    private static string SeeTheTimes(string club) => $"It's at {club}. See the times, and say if you're in.";
}
