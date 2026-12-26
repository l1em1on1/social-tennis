namespace SocialTennis.Api.Features.Notifications.Contracts;

public record NotificationSummary(
    Guid Id, string Title, IReadOnlyList<string> Lines, NotificationSummaryLink? Link, DateTimeOffset SentAt, bool Read);
