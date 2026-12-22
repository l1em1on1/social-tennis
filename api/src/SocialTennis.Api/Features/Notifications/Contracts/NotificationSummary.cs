namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>One Notification, as it was worded when it was sent.</summary>
/// <param name="Title">The one line that says it all.</param>
/// <param name="Lines">Short lines of plain text, in order.</param>
/// <param name="Link">Where to see it in the web app, if anywhere.</param>
/// <param name="Read">The User has seen it.</param>
public record NotificationSummary(
    Guid Id, string Title, IReadOnlyList<string> Lines, NotificationSummaryLink? Link, DateTimeOffset SentAt, bool Read);
