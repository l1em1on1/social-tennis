namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>The signed-in User's notification switches: the main one, and one for each group.</summary>
/// <param name="On">They get notifications: true unless they turned them off. Off, none come, whatever the groups say.</param>
/// <param name="Games">The group for League Games is on.</param>
/// <param name="Socials">The group for Socials is on.</param>
/// <param name="Leagues">The group for Clubs and Leagues is on.</param>
/// <param name="Managing">The group for those who run a Club, its Leagues or its Socials is on; none for a User who runs none, who isn't offered it.</param>
/// <param name="ManagingPushed">
/// That group has news for this User which goes to their devices too: someone asking to join a Club, or a Social short of
/// players. False for one who only runs Leagues, whose news stays in the app.
/// </param>
public record GetNotificationPreferenceResponse(bool On, bool Games, bool Socials, bool Leagues, bool? Managing, bool ManagingPushed);
