namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// Unpaired are the doubles Players the start removes. Divisions are sizes, top first, adding up to the Competitors,
/// except in Foursomes: as many Divisions of 4 as fit, so the Manager leaves the rest out, or finds more.
/// </summary>
public record GetLeagueStartResponse(
    IReadOnlyList<LeagueStartCompetitor> Competitors,
    int DivisionSize,
    IReadOnlyList<int> Divisions,
    IReadOnlyList<LeagueStartPlayer> Unpaired,
    int WaitingRequestCount,
    LeagueStageSummary FirstStage);
