namespace SocialTennis.Api.Features.Users.Contracts;

/// <summary>
/// AdminBySetting: their email is in Auth:AdminEmails, which can only be changed where the app is deployed. LastAdmin:
/// removing their role is refused, so the app is never left with nobody able to act.
/// </summary>
public record UserSummary(
    Guid Id,
    string Email,
    IReadOnlyList<UserClubRole> Clubs,
    bool Admin,
    bool AdminBySetting,
    bool LastAdmin,
    bool SignedIn,
    IReadOnlyList<UserPlayer> Players);
