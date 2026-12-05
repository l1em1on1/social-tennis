namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One round of a week's draw (#16): its start, and its games, court 1 first.</summary>
/// <param name="StartTime">When it starts, where the Club is: the week's start, and a round's length for each round before it.</param>
/// <param name="Scored">
/// A game in it has a score (PR 7), so it was played: its names stay as they played it, whatever changes on the list
/// after. A round without one follows the list.
/// </param>
/// <param name="Places">
/// For a round with a score: who held each of the draw's places in it, place 1 first, as it was played, those in no game
/// of it too, for a game added to it. None for a round without one: its places are the draw's now.
/// </param>
/// <param name="PlacesVersion">
/// A version of who holds its places as read: its own once it has a score, the draw's now otherwise. A game added to it
/// sends it back, and is refused if they've changed since (#349 review), even when the round got its score meanwhile.
/// </param>
public record SocialDrawRound(
    int Round, TimeOnly StartTime, IReadOnlyList<SocialDrawGame> Games, bool Scored, IReadOnlyList<SocialGamePlace> Places, int PlacesVersion);
