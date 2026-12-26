using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// For those who run the Social, and never an email (ADR-0024). GenderUnset: the Social is for one gender and this
/// Player's isn't set, so that limit didn't keep them out.
/// </summary>
public record SocialListDetails(int? Level, PlayerGender? Gender, int Rating, int SocialGames, bool GenderUnset);
