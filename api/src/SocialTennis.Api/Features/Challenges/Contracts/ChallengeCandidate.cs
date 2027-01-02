namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>Level is null where the Club hasn't given one.</summary>
public record ChallengeCandidate(Guid PlayerId, string Name, int? Level);
