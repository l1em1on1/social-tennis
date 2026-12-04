namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One game of a round (#16): its court and its two sides, of two each, or one each in singles.</summary>
/// <param name="Court">The draw's number for the court, from 1: court 1 has the strongest games, singles after doubles.</param>
/// <param name="CourtName">The name the week gives that court (#120); null for a court with no name, "Court 2" on screen.</param>
public record SocialDrawGame(
    int Court,
    string? CourtName,
    bool Singles,
    IReadOnlyList<SocialGamePlace> Side1,
    IReadOnlyList<SocialGamePlace> Side2);
