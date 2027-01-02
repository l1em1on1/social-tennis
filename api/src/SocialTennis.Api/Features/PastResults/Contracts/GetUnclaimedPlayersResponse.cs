using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>Members are those an unclaimed Player can turn out to be: empty with none unclaimed.</summary>
public record GetUnclaimedPlayersResponse(IReadOnlyList<UnclaimedPlayer> Players, IReadOnlyList<PastResultNamePlayer> Members, PageInfo Page);
