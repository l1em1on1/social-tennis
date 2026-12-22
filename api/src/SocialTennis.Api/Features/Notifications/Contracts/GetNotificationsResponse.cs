using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>The signed-in User's Notifications, newest first.</summary>
public record GetNotificationsResponse(IReadOnlyList<NotificationSummary> Notifications, PageInfo Page);
