namespace SocialTennis.Api.Domain;

/// <summary>
/// Managers aren't here: they belong to a Club (<see cref="ClubRole"/>). 1 was Manager, for every Club, until then.
/// </summary>
[Flags]
public enum UserRoles
{
    None = 0,
    Admin = 2,
}
