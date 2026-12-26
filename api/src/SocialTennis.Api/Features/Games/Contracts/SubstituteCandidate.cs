namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>A name, never an email address (ADR-0024).</summary>
public record SubstituteCandidate(Guid PlayerId, string Name);
