namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// The replacement comes from off the ladder, into the place the withdrawn Team would have moved to.
/// </summary>
public record CloseReplacement(Guid TeamId, Guid ReplacementTeamId);
