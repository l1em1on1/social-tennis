namespace SocialTennis.Api.Domain;

/// <summary>
/// Permission roles a User holds everywhere (see CONTEXT.md). Managers aren't
/// here: they belong to a Club (<see cref="ClubRole"/>).
/// </summary>
/// <remarks>1 was Manager, for every Club, until Managers moved to Club roles.</remarks>
[Flags]
public enum UserRoles
{
    None = 0,
    Admin = 2,
}
