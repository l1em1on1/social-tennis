namespace SocialTennis.Api.Authentication;

/// <summary>
/// Managing isn't one: it's about a Club, so <see cref="Access.ManagerAccess"/> reads it when it's asked.
/// </summary>
public static class SessionRoles
{
    public const string Admin = "Admin";
}
