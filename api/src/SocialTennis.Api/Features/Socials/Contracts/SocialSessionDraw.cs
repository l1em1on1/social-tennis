using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Format and RoundCount are the ones it was made with. OutOfDate: a draw made now would differ, by the week's settings
/// or the courts the list fills; not when names have only left, whose places show empty. NowIn and NowOut are the names
/// that differ.
/// </summary>
public record SocialSessionDraw(
    SocialFormat Format,
    RiverStart? RiverStart,
    int RoundCount,
    int DoublesCourts,
    int SinglesCourts,
    DateTimeOffset MadeAt,
    IReadOnlyList<SocialGamePlace> Places,
    IReadOnlyList<SocialDrawRound> Rounds,
    bool OutOfDate,
    IReadOnlyList<SocialListEntry> NowIn,
    IReadOnlyList<SocialListEntry> NowOut,
    bool CanAddGames,
    int PlacesVersion);
