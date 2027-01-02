namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>
/// Only Saved counts towards ratings. Players are those a name in the Preview can be given to, and EarlierPicks whom the
/// saved upload gave the names it still asks about: both are empty with no Preview.
/// </summary>
public record GetPastResultsResponse(
    PastResultsSummary? Saved,
    PastResultsSummary? Preview,
    IReadOnlyList<PastResultNamePlayer> Players,
    IReadOnlyList<PastResultNamePick> EarlierPicks);
