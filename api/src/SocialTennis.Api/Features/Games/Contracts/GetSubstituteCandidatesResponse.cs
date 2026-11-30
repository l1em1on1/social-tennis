using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>The envelope for <see cref="GetSubstituteCandidates"/> (ADR-0012).</summary>
/// <param name="Candidates">By name.</param>
public record GetSubstituteCandidatesResponse(IReadOnlyList<SubstituteCandidate> Candidates, PageInfo Page);
