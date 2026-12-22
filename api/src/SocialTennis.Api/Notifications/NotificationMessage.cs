namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a notification says, the same for every channel (ADR-0040): a
/// title, a few short lines of plain text, a link into the web app, and any files. A composer writes it from a
/// notification's facts (<see cref="INotificationComposer"/>); each channel renders it its own way.
/// </summary>
/// <param name="About">
/// What it's news of, such as one Game's date. A channel that keeps messages replaces a User's earlier one about the
/// same thing, which this one makes out of date.
/// </param>
/// <param name="Title">The one line that says it all, such as "Your game's on: Sat 12 Dec, 18:30".</param>
/// <param name="Lines">Short lines of plain text, in order.</param>
/// <param name="Link">Where to see it in the web app, if anywhere.</param>
/// <param name="Attachments">Files that go with it. A channel that can't carry files leaves them out.</param>
public sealed record NotificationMessage(
    string About, string Title, IReadOnlyList<string> Lines, NotificationLink? Link, IReadOnlyList<NotificationAttachment> Attachments);

/// <summary>A link into the web app.</summary>
/// <param name="Text">What it says, such as "See the game".</param>
/// <param name="Path">Its path in the web app, such as <c>/games/{id}</c>: each channel puts it on the app's site.</param>
public sealed record NotificationLink(string Text, string Path);

/// <summary>A file a notification carries, such as a Game's calendar file.</summary>
/// <param name="Name">The file's name as the User sees it, such as <c>game-2030-12-12.ics</c>.</param>
/// <param name="ContentType">Its media type, such as <c>text/calendar</c>.</param>
public sealed record NotificationAttachment(string Name, string ContentType, byte[] Content);
