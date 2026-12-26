namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>The nightly run counts Saved alone.</summary>
public record GetPastResultsResponse(PastResultsSummary? Saved, PastResultsSummary? Preview);
