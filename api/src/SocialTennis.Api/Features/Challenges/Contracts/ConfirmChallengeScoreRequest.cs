namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>Version is that of the score they saw (ADR-0018).</summary>
public record ConfirmChallengeScoreRequest(uint Version);
