namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>Past: it's dealt with or out of date, and is there only to look back on.</summary>
public record NotificationSummary(
    Guid Id, string Title, IReadOnlyList<string> Lines, NotificationSummaryLink? Link, DateTimeOffset SentAt, bool Read, bool Past);
