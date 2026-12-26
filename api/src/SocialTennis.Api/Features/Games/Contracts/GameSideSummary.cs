namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// Side 1 is the Team higher on the ladder. PartnerTeamId is in Foursomes only, where a Side is two Teams of one.
/// </summary>
public record GameSideSummary(int Side, Guid TeamId, IReadOnlyList<GamePlayer> Players, Guid? PartnerTeamId = null, bool Withdrawn = false);
