using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>A Player's reply to one week of a Social (CONTEXT.md, RSVP; #15).</summary>
[JsonConverter(typeof(JsonStringEnumConverter<SocialAnswer>))]
public enum SocialAnswer
{
    /// <summary>Coming: on the week's list, in reply order, and given a place from its top.</summary>
    In = 1,

    /// <summary>Might come: shown, never given a place.</summary>
    Maybe = 2,

    /// <summary>Not coming: off the list.</summary>
    Out = 3,
}
