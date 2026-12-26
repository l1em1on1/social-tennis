using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Notifications.Contracts;

public record GetNotificationsResponse(IReadOnlyList<NotificationSummary> Notifications, PageInfo Page);
