using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>The envelope for <see cref="GetSocialAddablePlayers"/> (ADR-0010).</summary>
public record GetSocialAddablePlayersResponse(IReadOnlyList<SocialAddablePlayer> Players, PageInfo Page);
