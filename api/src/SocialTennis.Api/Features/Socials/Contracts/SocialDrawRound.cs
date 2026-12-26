namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// A round with a score keeps who played it, in Places; one without follows the list, so has none. PlacesVersion goes
/// back with a game added to the round, which is refused if its holders have changed.
/// </summary>
public record SocialDrawRound(
    int Round, TimeOnly StartTime, IReadOnlyList<SocialDrawGame> Games, bool Scored, IReadOnlyList<SocialGamePlace> Places, int PlacesVersion);
