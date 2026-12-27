using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>To a Social's week, or a week of coaching.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<SocialAnswer>))]
public enum SocialAnswer
{
    /// <summary>In reply order, and given a place from the top of the list.</summary>
    In = 1,

    /// <summary>Shown, never given a place.</summary>
    Maybe = 2,

    Out = 3,
}
