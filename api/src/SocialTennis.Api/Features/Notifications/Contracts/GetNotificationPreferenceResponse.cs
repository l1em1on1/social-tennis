namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>The signed-in User's notification switch (#22).</summary>
/// <param name="On">They get notifications: true unless they turned them off.</param>
public record GetNotificationPreferenceResponse(bool On);
