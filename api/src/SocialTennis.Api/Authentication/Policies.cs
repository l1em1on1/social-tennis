namespace SocialTennis.Api.Authentication;

/// <summary>
/// Named authorization policies, attached in each feature's routing table
/// (ADR-0017). Each manager policy is about the Club, League, Game or Player
/// its route names (<see cref="Access.ManagerAccess"/>); an Admin passes them all.
/// </summary>
public static class Policies
{
    public const string Admin = "Admin";

    /// <summary>A manager of anything: for a route that names nothing.</summary>
    public const string AnyManager = "AnyManager";

    /// <summary>Runs the Club in the route.</summary>
    public const string ClubManager = "ClubManager";

    /// <summary>Has any standing in the Club in the route: a role there, or a League of its they run.</summary>
    public const string ClubStaff = "ClubStaff";

    /// <summary>May create Leagues in the Club in the route: its managers and its League managers.</summary>
    public const string LeagueCreator = "LeagueCreator";

    /// <summary>Runs the League in the route, or the League of the Game in it: a manager of the Club, or of that League.</summary>
    public const string LeagueManager = "LeagueManager";

    /// <summary>Runs the Club of the League in the route, so says who manages that League.</summary>
    public const string LeagueClubManager = "LeagueClubManager";

    /// <summary>Runs a Club the Player in the route is in.</summary>
    public const string PlayerManager = "PlayerManager";

    /// <summary>
    /// Sees the Socials of the Club in the route, or the Social in it (#15): the Club's members, its Social managers
    /// and its managers.
    /// </summary>
    public const string SocialViewer = "SocialViewer";

    /// <summary>May create Socials in the Club in the route: its managers and its Social managers.</summary>
    public const string SocialCreator = "SocialCreator";

    /// <summary>Runs the Social in the route: a manager of its Club, or a Social manager it's given to.</summary>
    public const string SocialManager = "SocialManager";

    /// <summary>Runs the Club of the Social in the route, so says who runs that Social.</summary>
    public const string SocialClubManager = "SocialClubManager";
}
