using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>The latest first.</summary>
public record GetPlayerChallengeResultsResponse(IReadOnlyList<ChallengeView> Challenges, PageInfo Page);
