namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// Standings has Teams still tied in ladder order, or in the order the Players marked. PlayersTies is empty but in
/// Foursomes.
/// </summary>
public record LadderDivision(
    int Number,
    IReadOnlyList<LadderCompetitor> Competitors,
    IReadOnlyList<LadderGame> Games,
    IReadOnlyList<LadderStanding> Standings,
    IReadOnlyList<LadderPlayersTie> PlayersTies);
