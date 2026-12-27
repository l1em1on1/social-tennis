namespace SocialTennis.Api.Authentication;

/// <summary>
/// Attached in each feature's routing table (ADR-0017). Each manager policy is about the Club, League, Game or Social
/// its route names, but <see cref="AnyManager"/>, for a route that names nothing. An Admin passes them all.
/// </summary>
public static class Policies
{
    public const string Admin = "Admin";

    public const string AnyManager = "AnyManager";

    public const string ClubManager = "ClubManager";

    public const string ClubStaff = "ClubStaff";

    public const string LeagueCreator = "LeagueCreator";

    public const string LeagueManager = "LeagueManager";

    public const string SocialViewer = "SocialViewer";

    public const string SocialCreator = "SocialCreator";

    public const string SocialManager = "SocialManager";

    public const string CoachingManager = "CoachingManager";
}
