namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One round of a week's draw (#16): its start, and its games, court 1 first.</summary>
/// <param name="StartTime">When it starts, where the Club is: the week's start, and a round's length for each round before it.</param>
/// <param name="Scored">
/// A game in it has a score (PR 7), so it was played: its names stay as they played it, whatever changes on the list
/// after. A round without one follows the list.
/// </param>
public record SocialDrawRound(int Round, TimeOnly StartTime, IReadOnlyList<SocialDrawGame> Games, bool Scored);
