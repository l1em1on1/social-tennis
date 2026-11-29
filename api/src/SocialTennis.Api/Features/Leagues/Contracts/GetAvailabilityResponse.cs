namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A Player's days in their League's current Stage (#9, #276).</summary>
/// <param name="Stage">The Stage they're for: its days are the only ones that can be picked.</param>
/// <param name="Days">The days they picked, earliest first, each with its time. A day not picked isn't free.</param>
/// <param name="LastDay">The last day that can be picked: the Stage's end, or the League's end once the Stage is past its deadline and still open.</param>
/// <param name="Today">Today in the Club's time zone (ADR-0016): the days before it have gone, and suit no Game.</param>
public record GetAvailabilityResponse(LeagueStageSummary Stage, IReadOnlyList<AvailabilityDay> Days, DateOnly LastDay, DateOnly Today);
