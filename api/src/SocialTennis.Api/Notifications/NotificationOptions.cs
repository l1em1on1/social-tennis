namespace SocialTennis.Api.Notifications;

public class NotificationOptions
{
    public const string SectionName = "Notifications";

    /// <summary>Sign-in links aren't notifications, and still go.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>By the notification record's name. Only an explicit true permits delivery.</summary>
    public Dictionary<string, Dictionary<DeliveryChannel, bool>> Routes { get; set; } = new(StringComparer.OrdinalIgnoreCase);

    public bool Allows(string kind, DeliveryChannel channel) =>
        Enabled && Routes.TryGetValue(kind, out var route) && route.GetValueOrDefault(channel);
}
