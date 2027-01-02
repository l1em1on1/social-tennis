namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>
/// Matched are the names that are one Player of the Club, or the one saving bound them to. SharedNames are those two or
/// more have, and no one was picked for. NewNames are those no one has: saving a preview makes an unclaimed Player for
/// each that isn't given to someone, and on the saved upload their Player has gone since, so they count as someone new.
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
