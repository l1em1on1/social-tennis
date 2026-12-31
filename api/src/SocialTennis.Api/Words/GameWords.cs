namespace SocialTennis.Api.Words;

/// <summary>Match is who plays whom ("Ann v Bob"), and where the League and Club.</summary>
public static class GameWords
{
    public const string SomePlayer = "A player";

    public const string SomeManager = "A manager";

    public const string AnyoneCanChangeIt = "Not right? Anyone who played can change it until the stage closes.";

    public const string AskAManager = "Not right? Ask a league manager to change it.";

    private const string SeeGame = "See the game";

    private const string NotNeeded = "You're not needed as a sub any more";

    public static MessageWords DateAgreed(string setBy, string match, string where, DateOnly date, TimeOnly? startTime, string? court)
    {
        var when = Written.When(date, startTime);
        return new(
            $"Your game's on: {when}",
            "A game date has been agreed",
            [$"{setBy} set the date for your game.", match, string.IsNullOrEmpty(court) ? when : $"{when} · {court}", where],
            SeeGame);
    }

    /// <summary>Doesn't say the Game needs a new Date: a Score can go in without one, and this is still kept.</summary>
    public static MessageWords DateCleared(string clearedBy, string match, string where, DateOnly date, TimeOnly? startTime) => new(
        $"Your game's not on {Written.When(date, startTime)} any more",
        "A game date has been cleared",
        [$"{clearedBy} cleared the date for your game.", match, where],
        SeeGame);

    public static MessageWords ScoreIn(ScoredGame game, string whatNext) => Scored("Your game's score is in", "A game score is in", game, whatNext);

    public static MessageWords ScoreChanged(ScoredGame game, string whatNext) =>
        Scored("Your game's score was changed", "A game score was changed", game, whatNext);

    public static MessageWords ScoreToConfirm(ScoredGame game, DateTimeOffset answerBy) => Scored(
        "Can you confirm your game's score?",
        "A game score needs confirming",
        game,
        $"Is it right? Confirm it, or say what you have, by {Written.When(answerBy)}. After that it stands.");

    public static MessageWords ScoreQueried(string queriedBy, string match, string theirResult, string where) => new(
        "Your game's score has been queried",
        "A game score was queried",
        [
            $"{queriedBy} has a different score.",
            match,
            theirResult,
            "If theirs is right, accept it. If not, a league manager will sort it out.",
            where,
        ],
        SeeGame);

    public static MessageWords SubNamed(string sub, string standingInFor, string match, string where, DateOnly? date, TimeOnly? startTime)
    {
        var when = date is { } day ? Written.When(day, startTime) : null;
        return new(
            when is null ? "You're in as a sub" : $"You're in as a sub: {when}",
            "You've been picked as a sub",
            [$"{sub} is playing for {standingInFor}.", match, when ?? "There's no date for it yet.", where],
            SeeGame);
    }

    /// <summary>Not the Game's Date, which may still change while this is kept.</summary>
    public static MessageWords SubNotNeeded(string sub, string match, string where) => new(
        NotNeeded, NotNeeded, [$"{sub} was going to stand in, and doesn't need to now.", match, where], "See your games");

    public static string Result(string winners, IEnumerable<string> sets, bool retired) =>
        $"{winners} won {string.Join(" ", sets)}{(retired ? " (retired)" : "")}";

    private static MessageWords Scored(string title, string lockScreen, ScoredGame game, string whatNext) => new(
        title,
        lockScreen,
        [
            $"{game.By} {(game.Changed ? "changed" : "entered")} the score.",
            game.Match,
            game.Result,
            $"Played {Written.Day(game.PlayedOn)}",
            whatNext,
            game.Where,
        ],
        SeeGame);
}

public sealed record ScoredGame(string By, bool Changed, string Match, string Result, DateOnly PlayedOn, string Where);
