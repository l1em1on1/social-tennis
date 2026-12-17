namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>A Club's Past results: the upload the nightly run counts, and one an Admin has still to save or discard.</summary>
public record GetPastResultsResponse(PastResultsSummary? Saved, PastResultsSummary? Preview);
