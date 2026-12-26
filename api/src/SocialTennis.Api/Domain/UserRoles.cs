namespace SocialTennis.Api.Domain;

/// <summary>
/// Managers aren't here: they belong to a Club (<see cref="ClubRole"/>). Don't reuse 1: it was Manager, for every Club,
/// before Club roles.
/// </summary>
[Flags]
public enum UserRoles
{
    None = 0,
    Admin = 2,
}
