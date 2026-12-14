using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>The envelope for <see cref="GetSocialAddablePlayers"/> (ADR-0012).</summary>
/// <param name="UsesWorkedOutRating">
/// Whether the Social's Club uses the Rating worked out from results (ADR-0044): a guest is then added with a Level,
/// not a Rating.
/// </param>
public record GetSocialAddablePlayersResponse(IReadOnlyList<SocialAddablePlayer> Players, PageInfo Page, bool UsesWorkedOutRating);
