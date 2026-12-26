using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Contracts;

/// <summary>Side 1's games first. A Match Tiebreak's games are its points.</summary>
public record SetScore(int First, int Second, int? FirstTiebreak, int? SecondTiebreak, bool MatchTiebreak)
{
    public static IReadOnlyList<SetScore> Of(ScoreFormat format, IReadOnlyList<ScoreSet> sets) =>
        [.. sets.Select((set, index) => new SetScore(set.First, set.Second, set.FirstTiebreak, set.SecondTiebreak, format.IsMatchTiebreak(index)))];
}
