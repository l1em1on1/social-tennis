namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>LastDay is the latest it can move to.</summary>
public record GetChallengeResponse(ChallengeView Challenge, DateOnly LastDay);
