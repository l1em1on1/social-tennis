namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>Who stands in for whom in a Game (#11): named for it, or once it has a Score, who did.</summary>
/// <param name="Side">The Side they play on: the replaced Player's.</param>
/// <param name="ReplacedPlayerId">The regular Player who doesn't play it.</param>
/// <param name="Replaced">Their name.</param>
/// <param name="SubstituteId">The Player who plays in their place.</param>
/// <param name="Substitute">Their name.</param>
public record GameSubstituteSummary(int Side, Guid ReplacedPlayerId, string Replaced, Guid SubstituteId, string Substitute);
