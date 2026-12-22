namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>How many Notifications the signed-in User hasn't read.</summary>
public record GetUnreadNotificationCountResponse(int Unread);
