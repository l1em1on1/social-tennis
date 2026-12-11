using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A Player in a Club, as a Manager sees them.</summary>
/// <param name="UserId">The User holding the Player: who a role is given to (#220).</param>
/// <param name="Email">The email of that User.</param>
/// <param name="SignedIn">
/// Whether that User has ever signed in. False for a Player a Manager added for
/// someone who hasn't arrived yet.
/// </param>
/// <param name="Level">The Player's Level in this Club, which its managers give (#340).</param>
/// <param name="Rating">Player Rating, which a Manager sets (ADR-0007).</param>
/// <param name="Roles">The roles that User holds in the Club: the same for every Player they hold.</param>
public record ClubMember(
    Guid PlayerId,
    Guid UserId,
    string Name,
    string Email,
    bool SignedIn,
    PlayerGender? Gender,
    int? Level,
    int Rating,
    IReadOnlyList<ClubRoleKind> Roles);
