namespace SocialTennis.Api.Domain;

/// <summary>
/// The web app's lib/score.ts mirrors these, code for code: change one, change the other.
/// A Set of N games is won at N with a lead of two or more, or N–(N−1) on a tiebreak at (N−1)–(N−1): first to 7 points
/// and 2 clear, ending as soon as someone is. A Match Tiebreak is first to 10 points and 2 clear, the same way. A
/// Retirement keeps the Sets as they stood: its last may be unfinished, and they mustn't already finish the Game.
/// </summary>
public static class ScoreRules
{
    public const int TiebreakPoints = 7;

    public const int MatchTiebreakPoints = 10;

    /// <summary>
    /// RetirementWinner is the declared Side, or null for a Game played out. Problems are keyed by the request's wire
    /// name (sets, sets[1]).
    /// </summary>
    public static ScoreCheck Check(ScoreFormat format, IReadOnlyList<ScoreSet> sets, int? retirementWinner)
    {
        if (sets.Count == 0)
        {
            return ScoreCheck.Refused("sets", new FieldProblem(FieldErrorCode.NoSets, "Enter the score of each set."));
        }

        if (sets.Count > format.SetsPerGame)
        {
            return ScoreCheck.Refused("sets", new FieldProblem(
                FieldErrorCode.TooManySets,
                format.SetsPerGame == 1 ? "This league plays one set." : "This league plays best of three sets.",
                format.SetsPerGame));
        }

        var toWin = format.SetsPerGame == 1 ? 1 : 2;
        int[] won = [0, 0];
        for (var index = 0; index < sets.Count; index++)
        {
            if (won.Max() == toWin)
            {
                return ScoreCheck.Refused($"sets[{index}]", new FieldProblem(FieldErrorCode.GameAlreadyWon, "The game was already won: there's no set after that."));
            }

            var set = CheckSet(format, sets[index], format.IsMatchTiebreak(index));
            var lastOfRetirement = retirementWinner is not null && index == sets.Count - 1;
            switch (set.State)
            {
                case SetState.Won:
                    won[set.Winner - 1]++;
                    break;
                case SetState.Unfinished when lastOfRetirement:
                    break;
                default:
                    return ScoreCheck.Refused($"sets[{index}]", set.Problem!);
            }
        }

        var finished = won.Max() == toWin;
        if (retirementWinner is { } declared)
        {
            return finished
                ? ScoreCheck.Refused("sets", new FieldProblem(FieldErrorCode.NotARetirement, "These sets finish the game, so it wasn't a retirement."))
                : ScoreCheck.Won(declared);
        }

        return finished
            ? ScoreCheck.Won(won[0] == toWin ? 1 : 2)
            : ScoreCheck.Refused("sets", new FieldProblem(FieldErrorCode.GameUnfinished, "The game isn't finished: enter the rest of the sets, or record a retirement."));
    }

    private enum SetState
    {
        Won,
        Unfinished,
        Impossible,
    }

    private readonly record struct SetResult(SetState State, int Winner, FieldProblem? Problem)
    {
        public static SetResult WonBy(int side) => new(SetState.Won, side, null);

        public static SetResult Unfinished(FieldErrorCode code, string message, int? limit = null) =>
            new(SetState.Unfinished, 0, new FieldProblem(code, message, limit));

        public static SetResult Impossible(FieldErrorCode code, string message, int? limit = null) =>
            new(SetState.Impossible, 0, new FieldProblem(code, message, limit));
    }

    private static SetResult CheckSet(ScoreFormat format, ScoreSet set, bool matchTiebreak)
    {
        var (high, low) = (Math.Max(set.First, set.Second), Math.Min(set.First, set.Second));
        var leader = set.First > set.Second ? 1 : 2;
        var hasPoints = set.FirstTiebreak is not null || set.SecondTiebreak is not null;
        if (matchTiebreak)
        {
            if (hasPoints)
            {
                return SetResult.Impossible(FieldErrorCode.MatchTiebreakHasPoints, "A match tiebreak's points are its score: it has no tiebreak of its own.");
            }

            return Race(high, low, matchTiebreak: true) is { } problem ? problem : SetResult.WonBy(leader);
        }

        var games = format.GamesPerSet;
        if (high > games)
        {
            return SetResult.Impossible(FieldErrorCode.SetTooLong, $"A set ends at {games} games.", games);
        }

        if (high == games && low == games - 1)
        {
            if (set.FirstTiebreak is not { } first || set.SecondTiebreak is not { } second)
            {
                return SetResult.Impossible(
                    FieldErrorCode.TiebreakMissing, $"A {games}–{games - 1} set was won on a tiebreak at {games - 1}–{games - 1}: enter its points.", games);
            }

            if (Race(Math.Max(first, second), Math.Min(first, second), matchTiebreak: false) is { } problem)
            {
                // Unfinished points can't have won the Set.
                return problem with { State = SetState.Impossible };
            }

            return (first > second ? 1 : 2) == leader
                ? SetResult.WonBy(leader)
                : SetResult.Impossible(FieldErrorCode.TiebreakLost, "The side that won the tiebreak wins the set.");
        }

        if (high == games - 1 && low == games - 1)
        {
            if (!hasPoints)
            {
                return SetResult.Unfinished(FieldErrorCode.TiebreakToPlay, $"At {games - 1}–{games - 1} the set goes to a tiebreak: enter its points.", games);
            }

            if (set.FirstTiebreak is not { } first || set.SecondTiebreak is not { } second)
            {
                return SetResult.Impossible(FieldErrorCode.TiebreakHalfMissing, "Enter both sides' tiebreak points.");
            }

            // A tiebreak still being played, in a Retirement; a finished one wins the Set.
            return Race(Math.Max(first, second), Math.Min(first, second), matchTiebreak: false) is { } problem
                ? problem
                : SetResult.Impossible(FieldErrorCode.TiebreakFinished, $"A finished tiebreak wins the set {games}–{games - 1}.", games);
        }

        if (hasPoints)
        {
            return SetResult.Impossible(FieldErrorCode.TiebreakNotPlayed, $"Only a set won {games}–{games - 1} has tiebreak points.", games);
        }

        if (high == games)
        {
            return low <= games - 2
                ? SetResult.WonBy(leader)
                : SetResult.Impossible(FieldErrorCode.SetWonByBoth, $"{games}–{games} can't happen: at {games - 1}–{games - 1} the set goes to a tiebreak.", games);
        }

        return SetResult.Unfinished(FieldErrorCode.SetUnfinished, $"A set ends at {games} games, or {games}–{games - 1} on a tiebreak.", games);
    }

    /// <summary>A race to the target, 2 clear. Null once won, or why it isn't.</summary>
    private static SetResult? Race(int high, int low, bool matchTiebreak)
    {
        var (name, target) = matchTiebreak ? ("match tiebreak", MatchTiebreakPoints) : ("tiebreak", TiebreakPoints);
        if (high < target)
        {
            return SetResult.Unfinished(
                matchTiebreak ? FieldErrorCode.MatchTiebreakTooShort : FieldErrorCode.TiebreakTooShort,
                $"A {name} is first to {target} points.",
                target);
        }

        if (high > target && high - low > 2)
        {
            return SetResult.Impossible(
                matchTiebreak ? FieldErrorCode.MatchTiebreakTooLong : FieldErrorCode.TiebreakTooLong,
                $"Past {target}, a {name} ends as soon as someone is 2 points clear.",
                target);
        }

        return high - low < 2
            ? SetResult.Unfinished(
                matchTiebreak ? FieldErrorCode.MatchTiebreakTooClose : FieldErrorCode.TiebreakTooClose,
                $"A {name} needs a 2-point lead, like {target}–{target - 2} or {target + 1}–{target - 1}.",
                target)
            : null;
    }
}

public sealed record ScoreCheck(int Winner, string? Field, FieldProblem? Problem)
{
    public bool IsValid => Field is null;

    public static ScoreCheck Won(int side) => new(side, null, null);

    public static ScoreCheck Refused(string field, FieldProblem problem) => new(0, field, problem);
}
