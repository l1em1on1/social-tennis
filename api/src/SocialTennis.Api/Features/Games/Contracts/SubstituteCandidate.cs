namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>A member of the League's Club who could stand in for a Game (#11): a name, never an email address (ADR-0024).</summary>
public record SubstituteCandidate(Guid PlayerId, string Name);
