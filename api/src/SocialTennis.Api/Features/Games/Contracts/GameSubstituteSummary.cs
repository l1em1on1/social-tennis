namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>Named for it, or once it has a Score, who did.</summary>
public record GameSubstituteSummary(int Side, Guid ReplacedPlayerId, string Replaced, Guid SubstituteId, string Substitute);
