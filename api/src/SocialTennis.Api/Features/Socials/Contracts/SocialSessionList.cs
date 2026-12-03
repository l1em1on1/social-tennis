namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// A week's list (#15, ADR-0038): the Ins in order, cut by the week's courts into those with a place and those
/// waiting, and the Maybes, who are shown but never placed. A guest is always In.
/// </summary>
/// <param name="Playing">The top of the list, in order: courts × 4, or × 2 for singles only, and two more for a singles court.</param>
/// <param name="Waiting">The rest of the list, in order: the first moves up first.</param>
/// <param name="Maybes">In reply order.</param>
/// <param name="DoublesCourts">Courts of four the places fill.</param>
/// <param name="SinglesCourts">Courts of two the places fill.</param>
public record SocialSessionList(
    IReadOnlyList<SocialListEntry> Playing,
    IReadOnlyList<SocialListEntry> Waiting,
    IReadOnlyList<SocialListEntry> Maybes,
    int DoublesCourts,
    int SinglesCourts);
