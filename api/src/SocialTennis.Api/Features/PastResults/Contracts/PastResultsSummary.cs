namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>What an upload holds, and how its names match the Club's members today.</summary>
/// <param name="Counted">Its rows read, which a saved upload's nightly run counts.</param>
/// <param name="From">The first date of a row read; none without one.</param>
/// <param name="To">The last.</param>
/// <param name="Names">The people its rows name, as they're matched: spaces collapsed, capitals ignored.</param>
/// <param name="Matched">Of those, the names one member of the Club has.</param>
/// <param name="SharedNames">The names two or more members have, so none counts them, spaces collapsed.</param>
/// <param name="Refused">The rows not read, in sheet and row order.</param>
public record PastResultsSummary(
    Guid Id,
    DateTimeOffset UploadedAt,
    int Counted,
    DateOnly? From,
    DateOnly? To,
    int Names,
    int Matched,
    IReadOnlyList<string> SharedNames,
    IReadOnlyList<PastResultRefusalSummary> Refused);
