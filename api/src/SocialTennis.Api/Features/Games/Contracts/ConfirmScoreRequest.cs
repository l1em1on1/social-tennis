namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>Version is the confirmation's that the Player saw (ADR-0018).</summary>
public record ConfirmScoreRequest(uint Version);
