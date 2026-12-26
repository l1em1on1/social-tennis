namespace SocialTennis.Api.Access;

/// <summary>RunsLeagues is true for a League manager with no League yet. Socials are apart.</summary>
public sealed record ManagerRoles(bool RunsLeagues, bool RunsAClub, bool RunsSocials);
