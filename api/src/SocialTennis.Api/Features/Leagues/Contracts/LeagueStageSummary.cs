namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>EndDate is the deadline: the end of that day, in the Club's time zone (ADR-0016).</summary>
public record LeagueStageSummary(int Number, DateOnly StartDate, DateOnly EndDate);
