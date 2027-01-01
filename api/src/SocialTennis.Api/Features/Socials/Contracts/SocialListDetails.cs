using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// For those who run the Social, and never an email (ADR-0024). Rating is a doubles one, and RatingResults how many
/// doubles results it comes from: null when it's a Level's start, or they haven't been counted yet. GenderUnset: the Social is for one gender and this
/// Player's isn't set, so that limit didn't keep them out.
/// </summary>
public record SocialListDetails(int? Level, PlayerGender? Gender, int Rating, int? RatingResults, int SocialGames, bool GenderUnset);
