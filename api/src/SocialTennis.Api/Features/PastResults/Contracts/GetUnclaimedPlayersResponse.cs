using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>The envelope for <see cref="GetUnclaimedPlayers"/> (ADR-0010).</summary>
public record GetUnclaimedPlayersResponse(IReadOnlyList<UnclaimedPlayer> Players, PageInfo Page);
