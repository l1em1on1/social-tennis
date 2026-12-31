namespace SocialTennis.Api.Words;

public static class LeagueWords
{
    private const string SeeLeague = "See the league";

    private const string AnswerThem = "Answer them";

    private const string WaitingLockScreen = "Someone's waiting for your answer";

    private const string MixUp = "Think it's a mix-up? Have a word with whoever runs the league.";

    /// <summary>For everyone on the ladder, so it names nobody's Division or opponents.</summary>
    public static MessageWords StageOpened(string league, string club, int stage, DateOnly start, DateOnly end) => new(
        stage == 1 ? $"{league} has started" : $"{league} is on to stage {stage}",
        "You've new games to play",
        ["See who you're playing, and agree some dates.", $"Stage {stage}: {Written.Day(start)} to {Written.Day(end)}", club],
        SeeLeague);

    public static MessageWords AskingToJoin(string player, string? partner, string league, string club) => new(
        $"{player} is asking to join {league}{(partner is null ? "" : $" with {partner}")}",
        WaitingLockScreen,
        ["They're not in it until you answer.", club],
        AnswerThem);

    public static MessageWords AskingToWithdraw(string player, string league, string club) => new(
        $"{player} is asking to withdraw from {league}",
        WaitingLockScreen,
        ["They're still in it until you answer.", club],
        AnswerThem);

    public static MessageWords LetIn(string player, string? partner, string league, string club) => new(
        $"{Written.Are(partner is null ? [player] : [player, partner])} in {league}",
        "You're in a league",
        [$"{(partner is null ? "Your" : $"{player}'s")} request to join has been approved.", club],
        SeeLeague);

    public static MessageWords NotLetIn(string player, string league, string club) => new(
        $"{player} didn't get into {league}",
        "A league answered your request",
        [$"Your request to join wasn't approved. {MixUp}", club],
        SeeLeague);

    public static MessageWords Withdrawn(string player, string? partner, string league, string club) => WithdrawalAnswered(
        partner is null ? $"{player} has withdrawn from {league}" : $"{player} and {partner} have withdrawn from {league}",
        $"{RequestToWithdraw(player, partner)} has been approved.",
        club);

    public static MessageWords NotWithdrawn(string player, string? partner, string league, string club) => WithdrawalAnswered(
        $"{Written.Are(partner is null ? [player] : [player, partner])} still in {league}",
        $"{RequestToWithdraw(player, partner)} wasn't approved. {MixUp}",
        club);

    private static MessageWords WithdrawalAnswered(string title, string answer, string club) =>
        new(title, "A league answered a request to withdraw", [answer, club], SeeLeague);

    private static string RequestToWithdraw(string player, string? partner) =>
        partner is null ? "Your request to withdraw" : $"{player}'s request to withdraw";
}
