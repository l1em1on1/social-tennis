using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>Latest first, and never a Private one.</summary>
public record GetClubChallengeResultsResponse(IReadOnlyList<ClubChallengeResult> Results, PageInfo Page);

/// <summary>
/// Side1 and Side2 are their Players' names. Sets is one holding the games each side won when ScoreFormat is null.
/// Winner is null when those were level.
/// </summary>
public record ClubChallengeResult(
    Guid Id,
    ChallengeKind Kind,
    DateOnly Date,
    IReadOnlyList<string> Side1,
    IReadOnlyList<string> Side2,
    ScoreFormat? ScoreFormat,
    IReadOnlyList<ScoreSet> Sets,
    int? Winner,
    bool Retired);
