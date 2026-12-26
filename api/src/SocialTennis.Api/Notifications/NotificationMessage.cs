namespace SocialTennis.Api.Notifications;

/// <summary>
/// LockScreen shows where anyone may read it: no name, place, date or time. A channel that keeps messages replaces a
/// User's earlier one with the same Subject.
/// </summary>
public sealed record NotificationMessage(
    NotificationSubject Subject, string Title, string LockScreen, IReadOnlyList<string> Lines, NotificationLink? Link,
    IReadOnlyList<NotificationAttachment> Attachments);

public sealed record NotificationLink(string Text, string Path);

public sealed record NotificationAttachment(string Name, string ContentType, byte[] Content);
