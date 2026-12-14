namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// One of the Club's courts another Social has at the same time: a heads-up beside it once it's picked, which never
/// stops the pick (ADR-0045).
/// </summary>
/// <param name="SocialName">
/// The other Social's, even to a Social manager who doesn't run it: its Club's members see every Social of it.
/// </param>
public record SocialCourtClash(Guid CourtId, string SocialName);
