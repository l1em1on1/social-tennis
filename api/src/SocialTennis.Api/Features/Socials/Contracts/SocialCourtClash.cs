namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// One of the Club's courts another Social has at the same time: a heads-up beside it once it's picked, which never
/// stops the pick.
/// </summary>
/// <param name="SocialName">
/// The other Social's, even to a Social manager who doesn't run it, since the Club's members see its Socials; "another
/// social" for an invitation-only one the caller isn't shown.
/// </param>
public record SocialCourtClash(Guid CourtId, string SocialName);
