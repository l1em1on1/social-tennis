namespace SocialTennis.Api.Features.Auth.Contracts;

/// <param name="Admin">An Admin, by grant or by configuration.</param>
/// <param name="Manages">
/// Manages a Club or a League, or as a League manager one to come (#220; an Admin manages them all), so
/// Manage has Leagues for them. What they may do with a Club, League or Game is said there. A Social
/// manager alone doesn't, until Manage has Socials: see <paramref name="ManagesSocials"/>.
/// </param>
/// <param name="ManagesClub">Manages a Club, so can let people into it (an Admin manages every Club).</param>
/// <param name="ManagesSocials">
/// Runs Socials somewhere (#15): a Social manager, a Club manager or an Admin. What they may do in each
/// Club, <c>GET /clubs</c> says (<c>canCreateSocials</c>), and each Social whether they run it.
/// </param>
public record GetCurrentUserResponse(Guid UserId, string Email, bool Admin, bool Manages, bool ManagesClub, bool ManagesSocials);
