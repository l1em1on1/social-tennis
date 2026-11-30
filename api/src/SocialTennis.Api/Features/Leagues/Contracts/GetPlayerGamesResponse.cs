using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A Player's Games this Stage, by League (#42): what Home shows them. An envelope (ADR-0012).</summary>
/// <param name="Leagues">Each League they're in whose current Stage is open, the soonest deadline first.</param>
/// <param name="StandingIn">
/// The Games they play as a Substitute (#11) in a Stage still open, in any League of a Club they're a member of,
/// whether or not they're in it: the earliest agreed Date first, then those with none.
/// </param>
/// <param name="Page">Counts <paramref name="Leagues"/>.</param>
public record GetPlayerGamesResponse(IReadOnlyList<PlayerGamesLeague> Leagues, IReadOnlyList<StandingInGame> StandingIn, PageInfo Page);
