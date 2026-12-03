using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>What a User's role in a Club lets them do there.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<ClubRoleKind>))]
public enum ClubRoleKind
{
    /// <summary>Runs the Club: its members, its Leagues and who manages those.</summary>
    Manager = 1,

    /// <summary>Creates Leagues there, and runs those they create or are assigned (#220).</summary>
    LeagueManager = 2,

    /// <summary>
    /// Creates the Club's Socials, and runs those they create or are given while they hold it (#15, ADR-0038). Held
    /// beside League manager, or alone. It is standing in the Club, over nothing of its Leagues or members.
    /// </summary>
    SocialManager = 3,
}
