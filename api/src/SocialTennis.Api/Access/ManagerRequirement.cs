using Microsoft.AspNetCore.Authorization;

namespace SocialTennis.Api.Access;

public enum ManagerStanding
{
    /// <summary>Manages something: the route names nothing.</summary>
    Any,

    ClubManager,

    /// <summary>A role there, of any kind.</summary>
    ClubStaff,

    LeagueCreator,

    /// <summary>Of the route's League, or of its Game's.</summary>
    LeagueManager,

    SocialViewer,

    SocialCreator,

    SocialManager,

    CoachingManager,
}

public sealed record ManagerRequirement(ManagerStanding Standing) : IAuthorizationRequirement;
