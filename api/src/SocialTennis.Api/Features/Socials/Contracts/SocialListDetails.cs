using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>What those who run a Social see of each name on its list (ADR-0024): never an email.</summary>
/// <param name="Level">The Player's Level in the Social's Club, or the one the manager gave a guest; null when it isn't set.</param>
/// <param name="Gender">The Player's gender; null when it isn't set, and for a guest.</param>
/// <param name="Rating">
/// The Player's Rating in the Social's Club, or a guest's, as the draw reads it: their Level's start, or the one worked
/// out from results once the Club uses it, or theirs in the Social itself once its draws use that and it's from enough
/// games. One who has left the Club reads as anyone new does.
/// </param>
/// <param name="SocialGames">How many of this Social's games their rating in it is from (<see cref="SocialListEntry.SocialRating"/>); 0 with none.</param>
/// <param name="GenderUnset">
/// The Social is for one gender, and this Player's isn't set, so that limit didn't keep them out. Never for a guest, nor
/// a Former player, whose gender went with their account.
/// </param>
public record SocialListDetails(int? Level, PlayerGender? Gender, int Rating, int SocialGames, bool GenderUnset);
