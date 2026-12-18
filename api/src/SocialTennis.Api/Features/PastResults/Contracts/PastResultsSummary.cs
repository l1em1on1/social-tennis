namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>What an upload holds, and how its names match the Club's Players today.</summary>
/// <param name="Counted">Its rows read, which a saved upload's nightly run counts.</param>
/// <param name="From">The first date of a row read; none without one.</param>
/// <param name="To">The last.</param>
/// <param name="Names">The people its rows name, as they're matched: spaces collapsed, capitals ignored.</param>
/// <param name="Matched">
/// Of those, the names that are one Player of the Club: a member or an unclaimed Player with it, or the one saving bound
/// it to.
/// </param>
/// <param name="SharedNames">The names two or more of them have, and no one was picked for, with the Players who have each.</param>
/// <param name="NewNames">
/// The names no one has, spaces collapsed: saving makes an unclaimed Player for each. On the saved upload, names whose
/// member has gone since, who count as someone new.
/// </param>
/// <param name="Refused">The rows not read, in sheet and row order.</param>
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
