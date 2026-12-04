using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// A week's draw (#16, ADR-0038): who plays with and against whom in each round, made by its manager from the week's
/// places. Seen by whoever sees the week, by name, guests included.
/// </summary>
/// <param name="Format">The format it was made in. The week's own may have changed since: see <paramref name="OutOfDate"/>.</param>
/// <param name="RiverStart">How the river's round 1 was drawn; null for the other formats.</param>
/// <param name="RoundCount">
/// The week's rounds when it was made. Up and down the river draws round 1, and each round after comes from the scores
/// of the one before (PR 7), so it has fewer until they're in.
/// </param>
/// <param name="DoublesCourts">Courts of four it fills, numbered first.</param>
/// <param name="SinglesCourts">Courts of two it fills, after them.</param>
/// <param name="Places">
/// Its places, place 1 first, and who holds each now: the rounds still to score are played by them. A round with a
/// score keeps who played it.
/// </param>
/// <param name="Rounds">Each round drawn, first first.</param>
/// <param name="OutOfDate">
/// A draw made now would differ: the week's courts, singles, format or rounds changed since, or the list's places fill
/// more courts now. Its manager should make it again. Not when names left with nobody to take their places: those
/// places show empty instead.
/// </param>
/// <param name="NowIn">When it's out of date: those the list places now who have no place in it.</param>
/// <param name="NowOut">When it's out of date: those with a place in it whom the list doesn't place now.</param>
/// <param name="CanAddGames">
/// The caller may add a game they played, by picking its players (PR 7): in the river, where the week keeps scores and
/// has started, to a Player in the draw, or to whoever runs the Social.
/// </param>
/// <param name="PlacesVersion">
/// A version of who holds its <paramref name="Places"/> now: a game added sends it back, and is refused if the list has
/// changed them since, for a round without a score (#349 review).
/// </param>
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
