using SocialTennis.Api.Words;
namespace SocialTennis.Api.Notifications;

/// <summary>
/// Made from its <see cref="MessageWords"/>. A channel that keeps messages replaces a User's earlier one with the same
/// Subject.
/// </summary>
public sealed record NotificationMessage(
    NotificationSubject Subject, string Title, string LockScreen, IReadOnlyList<string> Lines, NotificationLink? Link,
    IReadOnlyList<NotificationAttachment> Attachments)
{
    public static NotificationMessage Of(
        MessageWords words, NotificationSubject subject, string? path, params IReadOnlyList<NotificationAttachment> attachments) =>
        new(
            subject,
            words.Title,
            words.LockScreen,
            words.Lines,
            words.Link is { } text && path is not null ? new NotificationLink(text, path) : null,
            attachments);
}

public sealed record NotificationLink(string Text, string Path);

public sealed record NotificationAttachment(string Name, string ContentType, byte[] Content);
