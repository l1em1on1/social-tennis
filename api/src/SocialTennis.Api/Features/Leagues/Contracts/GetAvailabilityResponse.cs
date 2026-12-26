namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// LastDay is the Stage's end or, once it's past its deadline and still open, the next week from today. Today is in the
/// Club's time zone (ADR-0016).
/// </summary>
public record GetAvailabilityResponse(LeagueStageSummary Stage, IReadOnlyList<AvailabilityDay> Days, DateOnly LastDay, DateOnly Today);
