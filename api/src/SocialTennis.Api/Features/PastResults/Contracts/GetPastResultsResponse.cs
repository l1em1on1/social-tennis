namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>Only Saved counts towards ratings.</summary>
public record GetPastResultsResponse(PastResultsSummary? Saved, PastResultsSummary? Preview);
