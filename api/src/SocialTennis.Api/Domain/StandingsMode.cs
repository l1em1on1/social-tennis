using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>Either way, ties go by games difference, then head-to-head, then the Manager.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<StandingsMode>))]
public enum StandingsMode
{
    Standard = 1,

    /// <summary>
    /// 1 for a match won, 1 for a match played, and 1 more for playing every Game of the Stage in the Division.
    /// </summary>
    BonusPoints = 2,
}
