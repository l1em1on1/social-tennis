using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Games.Contracts;

public record GetSubstituteCandidatesResponse(IReadOnlyList<SubstituteCandidate> Candidates, PageInfo Page);
