namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One name on a week's list: a Player, or a guest.</summary>
/// <param name="Id">The name's own id on this week's list: what its manager moves or takes off.</param>
/// <param name="PlayerId">The Player; null for a guest.</param>
/// <param name="Name">
/// The Player's name ("Former player" once their account is deleted), or the guest's, which is "Guest" from 24 months
/// after the week.
/// </param>
/// <param name="Guest">Someone with no account, whom a manager added.</param>
/// <param name="HappyToPlaySingles">They said they're happy to play singles. It counts where the week has singles.</param>
/// <param name="SocialRating">
/// The Player's rating in this Social, from its own scored games, as the last nightly run worked it out: for everyone who
/// sees the list. Null for a guest, a Player with no game here yet, or while the Social keeps no scores.
/// </param>
/// <param name="Details">Level, gender and Rating, for those who run the Social; null for everyone else.</param>
public record SocialListEntry(
    Guid Id, Guid? PlayerId, string Name, bool Guest, bool HappyToPlaySingles, int? SocialRating, SocialListDetails? Details);
