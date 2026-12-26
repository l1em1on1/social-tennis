using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Answer is In for one a manager added. KeptOutBy keeps them from In or Maybe only: they may always reply Out, and
/// keep the answer they have.
/// </summary>
public record SocialSessionPlayer(
    Guid PlayerId,
    string Name,
    SocialAnswer? Answer,
    bool HappyToPlaySingles,
    SocialLimit? KeptOutBy,
    IReadOnlyList<SocialPlayerRound> Rounds);
