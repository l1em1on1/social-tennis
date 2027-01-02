using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Challenges;

internal static class ChallengeOrder
{
    /// <summary>Whoever made it first, then their partner, then the other side by name.</summary>
    public static IEnumerable<ChallengePlayer> Of(Challenge challenge) => challenge.Players
        .OrderBy(p => p.Side)
        .ThenBy(p => p.PlayerId != challenge.CreatedById)
        .ThenBy(p => p.Player.Name, StringComparer.Ordinal)
        .ThenBy(p => p.PlayerId);
}
