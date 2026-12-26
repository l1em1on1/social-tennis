namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>
/// Matched are the names that are one Player of the Club, or the one saving bound them to. SharedNames are those two or
/// more have, and no one was picked for. NewNames are those no one has: saving makes an unclaimed Player for each.
/// </summary>
public record PastResultsSummary(
    Guid Id,
    DateTimeOffset UploadedAt,
    int Counted,
    DateOnly? From,
    DateOnly? To,
    int Names,
    int Matched,
    IReadOnlyList<SharedPastResultName> SharedNames,
    IReadOnlyList<string> NewNames,
    IReadOnlyList<PastResultRefusalSummary> Refused);
