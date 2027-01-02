using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Words;

public static class ScoreLine
{
    /// <summary>Each Set, this Side's games first: "6–4", "6–5(3)", "[10–8]". With no format, they're the games won.</summary>
    public static IEnumerable<string> Of(ScoreFormat? format, IEnumerable<ScoreSet> sets, int side) => sets.Select((set, index) =>
    {
        var games = side == 1 ? $"{set.First}–{set.Second}" : $"{set.Second}–{set.First}";
        return format?.IsMatchTiebreak(index) == true ? $"[{games}]"
            : set is { FirstTiebreak: { } first, SecondTiebreak: { } second } ? $"{games}({Math.Min(first, second)})"
            : games;
    });
}
