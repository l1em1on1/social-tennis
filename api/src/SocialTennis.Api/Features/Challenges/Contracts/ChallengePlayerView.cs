namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>Side is 1 for whoever made it and their partner. IsYours is one the signed-in User holds.</summary>
public record ChallengePlayerView(Guid PlayerId, string Name, int Side, bool HasAccepted, bool IsYours);
