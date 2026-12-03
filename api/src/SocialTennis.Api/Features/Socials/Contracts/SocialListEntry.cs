namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One name on a week's list (#15): a Player, or a guest.</summary>
/// <param name="Id">The name's own id on this week's list: what its manager moves or takes off.</param>
/// <param name="PlayerId">The Player; null for a guest.</param>
/// <param name="Name">
/// The Player's name ("Former player" once their account is deleted), or the guest's, which is "Guest" from 24 months
/// after the week.
/// </param>
/// <param name="Guest">Someone with no account, whom a manager added.</param>
/// <param name="HappyToPlaySingles">They said they're happy to play singles. It counts where the week has singles.</param>
/// <param name="Details">Level, gender and Rating, for those who run the Social; null for everyone else.</param>
public record SocialListEntry(Guid Id, Guid? PlayerId, string Name, bool Guest, bool HappyToPlaySingles, SocialListDetails? Details);
