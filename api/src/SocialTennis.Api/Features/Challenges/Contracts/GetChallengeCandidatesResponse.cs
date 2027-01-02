using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>A Challenge made now can be on any day from Today, the Club's, to LastDay, and be a Counts one only if CanCount.</summary>
public record GetChallengeCandidatesResponse(
    IReadOnlyList<ChallengeCandidate> Candidates, PageInfo Page, DateOnly Today, DateOnly LastDay, bool CanCount);
