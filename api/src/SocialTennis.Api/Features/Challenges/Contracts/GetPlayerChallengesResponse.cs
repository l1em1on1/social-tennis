using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>The soonest first.</summary>
public record GetPlayerChallengesResponse(IReadOnlyList<ChallengeView> Challenges, PageInfo Page);
