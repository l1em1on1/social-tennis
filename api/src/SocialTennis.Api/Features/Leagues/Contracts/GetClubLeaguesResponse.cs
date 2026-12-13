using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>The envelope for <see cref="GetClubLeagues"/> (ADR-0012).</summary>
/// <param name="EndedCount">
/// How many of the Leagues the caller runs there have ended with no Join Request waiting, whichever list this is: for
/// the link to them.
/// </param>
public record GetClubLeaguesResponse(IReadOnlyList<ClubLeague> Leagues, PageInfo Page, int EndedCount);
