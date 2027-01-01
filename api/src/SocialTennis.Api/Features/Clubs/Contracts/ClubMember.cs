using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>
/// SignedIn is false for a Player a Manager added for someone who hasn't arrived yet. The Ratings are null until
/// the first ratings calculation for that Player. Roles are the User's, the same for every Player they hold.
/// </summary>
public record ClubMember(
    Guid PlayerId,
    Guid UserId,
    string Name,
    string Email,
    bool SignedIn,
    PlayerGender? Gender,
    int? Level,
    int? DoublesRating,
    int? SinglesRating,
    IReadOnlyList<ClubRoleKind> Roles);
