using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One of the caller's Players in the Social's Club, with their reply to a week (#15).</summary>
/// <param name="Answer">Their reply, or In if a manager added them; null if none.</param>
/// <param name="HappyToPlaySingles">With In or Maybe, whether they said they're happy to play singles.</param>
/// <param name="KeptOutBy">
/// The limit that keeps them from replying In or Maybe themselves; null if none does. They may always reply Out, and
/// keep the answer they have.
/// </param>
/// <param name="Rounds">Their rounds in the week's draw (#16), first first: none until it's made, or if they have no place in it.</param>
public record SocialSessionPlayer(
    Guid PlayerId,
    string Name,
    SocialAnswer? Answer,
    bool HappyToPlaySingles,
    SocialLimit? KeptOutBy,
    IReadOnlyList<SocialPlayerRound> Rounds);
