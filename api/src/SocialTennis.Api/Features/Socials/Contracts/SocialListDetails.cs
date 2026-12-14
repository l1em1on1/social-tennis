using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>What those who run a Social see of each name on its list (ADR-0024): never an email.</summary>
/// <param name="Level">The Player's Level in the Social's Club; null when it isn't set, and for a guest.</param>
/// <param name="Gender">The Player's gender; null when it isn't set, and for a guest.</param>
/// <param name="Rating">
/// The Player's Rating in the Social's Club (1 once they've left it), or the one the manager gave a guest (1 if none).
/// </param>
/// <param name="GenderUnset">
/// The Social is for one gender, and this Player's isn't set, so that limit didn't keep them out. Never for a guest, nor
/// a Former player, whose gender went with their account.
/// </param>
public record SocialListDetails(int? Level, PlayerGender? Gender, int Rating, bool GenderUnset);
