using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>ADR-0016. Either way a Stage stays open while anything awaits the Manager.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<StageRoll>))]
public enum StageRoll
{
    /// <summary>Reaching EndDate tries to close the Stage.</summary>
    Automatic = 1,

    /// <summary>The Stage stays open until the Manager closes it.</summary>
    Manual = 2,
}
