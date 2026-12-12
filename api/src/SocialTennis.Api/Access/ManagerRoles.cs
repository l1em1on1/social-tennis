namespace SocialTennis.Api.Access;

/// <summary>What a User runs anywhere: what <c>GET /auth/me</c> says, so the web knows which parts of Manage to show.</summary>
/// <param name="RunsLeagues">
/// Runs a Club or a League, or may create one: a role that runs Leagues, since a League they're given counts only with
/// it. Socials are apart, and the web shows Manage for either.
/// </param>
/// <param name="RunsAClub">Manages a Club, which is what lets them let people into one.</param>
/// <param name="RunsSocials">Runs Socials: a Club manager or a Social manager.</param>
public sealed record ManagerRoles(bool RunsLeagues, bool RunsAClub, bool RunsSocials);
