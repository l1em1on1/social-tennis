namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>A link into the web app.</summary>
/// <param name="Text">What it says, such as "See the game".</param>
/// <param name="Path">Its path in the web app, such as <c>/games/{id}</c>.</param>
public record NotificationSummaryLink(string Text, string Path);
