using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>Which of the Club's spreadsheet's sheets a row of its Past results is on.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<PastResultSheet>))]
public enum PastResultSheet
{
    /// <summary>"Doubles results".</summary>
    Doubles = 1,

    /// <summary>"Singles results".</summary>
    Singles = 2,
}
