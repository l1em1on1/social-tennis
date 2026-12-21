namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>An unclaimed Player, as the Club's managers see them.</summary>
/// <param name="Name">The name as the Club's Past results have it.</param>
/// <param name="Level">The Level the Admin gave them when saving; none if left blank.</param>
/// <param name="WorkedOutRating">Their Rating worked out from results; none until the first run after saving.</param>
public record UnclaimedPlayer(Guid PlayerId, string Name, int? Level, int? WorkedOutRating);
