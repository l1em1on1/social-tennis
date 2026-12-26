using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// EndedCount is of those the caller runs there with no Join Request waiting, whichever list this is: for the link to
/// them.
/// </summary>
public record GetClubLeaguesResponse(IReadOnlyList<ClubLeague> Leagues, PageInfo Page, int EndedCount);
