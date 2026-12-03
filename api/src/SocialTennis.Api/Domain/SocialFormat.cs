using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>How a Social's draw is made (#16, ADR-0038). The draw comes later; a Social and each of its weeks only say which.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<SocialFormat>))]
public enum SocialFormat
{
    /// <summary>Each round is mixed afresh, with even sides.</summary>
    FullRedraw = 1,

    /// <summary>Similar levels share a court, and players shift to the next court each round.</summary>
    NeighbouringCourts = 2,

    /// <summary>Only round 1 is drawn: winners move up a court, losers down, and pairs split, on court (<see cref="RiverStart"/>).</summary>
    UpAndDownTheRiver = 3,
}
