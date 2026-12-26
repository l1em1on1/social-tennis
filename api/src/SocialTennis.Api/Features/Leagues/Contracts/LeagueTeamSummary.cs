namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// Rating is the average of its Players': a Team has none of its own (CONTEXT.md, Team). Position and Division are null
/// off the ladder. LeavingPlayerId leaves at the close.
/// </summary>
public record LeagueTeamSummary(
    Guid Id, IReadOnlyList<Guid> PlayerIds, double Rating, int? Position, int? Division, bool Withdrawn = false, Guid? LeavingPlayerId = null);
