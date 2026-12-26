using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<PastResultRefusalReason>))]
public enum PastResultRefusalReason
{
    PlayerMissing = 1,

    ScoreMissing = 2,

    DateMissing = 3,

    /// <summary>Such as a name that isn't text or is too long, or games that aren't a whole number.</summary>
    WrongKind = 4,

    /// <summary>On both Sides, or both of one.</summary>
    SamePersonTwice = 5,

    /// <summary>After the day it was uploaded, in the Club's calendar.</summary>
    DateInFuture = 6,

    /// <summary>More than two years before the day it was uploaded.</summary>
    DateTooOld = 7,
}
