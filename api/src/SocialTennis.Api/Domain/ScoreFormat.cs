namespace SocialTennis.Api.Domain;

/// <summary>
/// See CONTEXT.md: Set, Match Tiebreak. A Set's tiebreak is played at one game short apiece (5–5, 8–8).
/// </summary>
public record ScoreFormat(int GamesPerSet, int SetsPerGame, bool MatchTiebreakDecider)
{
    public static readonly IReadOnlyList<int> AllowedGamesPerSet = [6, 9];

    public static readonly IReadOnlyList<int> AllowedSetsPerGame = [1, 3];

    public bool IsMatchTiebreak(int index) => MatchTiebreakDecider && SetsPerGame == 3 && index == 2;
}
