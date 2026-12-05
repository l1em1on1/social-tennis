namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One game of a round (#16): its court, its two sides, of two each, or one each in singles, and its score.</summary>
/// <param name="Id">What its score is entered against.</param>
/// <param name="Court">The draw's number for the court, from 1: court 1 has the strongest games, singles after doubles.</param>
/// <param name="CourtNumber">
/// The Club's number for the court it's played on (#352): the week's court in that place, court 1 the first it picks.
/// Null when the week has no court there now, as when one closed after the draw was made, until it's made again.
/// </param>
/// <param name="Score">Its score, where the week keeps scores (PR 7); null until one is entered.</param>
/// <param name="CanScore">
/// The caller may enter its score, or correct it, now: the week keeps scores and has started, and the caller is in the
/// game, or runs the Social.
/// </param>
public record SocialDrawGame(
    Guid Id,
    int Court,
    int? CourtNumber,
    bool Singles,
    IReadOnlyList<SocialGamePlace> Side1,
    IReadOnlyList<SocialGamePlace> Side2,
    SocialGameScore? Score,
    bool CanScore);
