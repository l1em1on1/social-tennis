namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Playing is cut from the top by the week's courts. The first of Waiting moves up first. A Maybe is never placed.
/// </summary>
public record SocialSessionList(
    IReadOnlyList<SocialListEntry> Playing,
    IReadOnlyList<SocialListEntry> Waiting,
    IReadOnlyList<SocialListEntry> Maybes,
    int DoublesCourts,
    int SinglesCourts);
