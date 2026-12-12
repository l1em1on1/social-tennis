namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>One Division of a Stage's ladder: its Teams, their Games (ADR-0031), and its Standings.</summary>
/// <param name="Number">1 at the top.</param>
/// <param name="Competitors">Its Teams, the higher place first.</param>
/// <param name="Games">Every pair of them once this Stage, in ladder order, each with its Score once entered.</param>
/// <param name="Standings">Every Team, first first; Teams still tied in ladder order, or in a Foursomes tie the Players marked, theirs.</param>
/// <param name="PlayersTies">Foursomes only: the ties its Players settle, marked or not. Empty otherwise.</param>
public record LadderDivision(
    int Number,
    IReadOnlyList<LadderCompetitor> Competitors,
    IReadOnlyList<LadderGame> Games,
    IReadOnlyList<LadderStanding> Standings,
    IReadOnlyList<LadderPlayersTie> PlayersTies);
