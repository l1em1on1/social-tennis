namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>
/// ManagingPushed: news of that group reaches this User's devices too, as a League's doesn't. Managing is null for a
/// User who runs nothing, as is OwnChanges: whether they're told of what they change as a manager, as its players are.
/// </summary>
public record GetNotificationPreferenceResponse(bool On, bool Games, bool Socials, bool Leagues, bool? Managing, bool ManagingPushed, bool? OwnChanges);
