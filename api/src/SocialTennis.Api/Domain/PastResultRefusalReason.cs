using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>Why a row of a Club's Past results wasn't read.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<PastResultRefusalReason>))]
public enum PastResultRefusalReason
{
    /// <summary>A Player's cell is empty.</summary>
    PlayerMissing = 1,

    /// <summary>A Side's games are empty.</summary>
    ScoreMissing = 2,

    /// <summary>The date is empty.</summary>
    DateMissing = 3,

    /// <summary>
    /// A cell isn't what its column holds: a name that isn't text, or is longer than a Player's can be; games that
    /// aren't a whole number from 0 to <c>PastResultsWorkbook.MaxGames</c>; a date that isn't one.
    /// </summary>
    WrongKind = 4,

    /// <summary>One name twice in the row: on both Sides, or both of one.</summary>
    SamePersonTwice = 5,

    /// <summary>Played after the day it was uploaded, in the Club's calendar.</summary>
    DateInFuture = 6,

    /// <summary>Played more than two years before the day it was uploaded.</summary>
    DateTooOld = 7,
}
