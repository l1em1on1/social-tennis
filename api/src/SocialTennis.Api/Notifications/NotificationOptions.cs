namespace SocialTennis.Api.Notifications;

/// <summary>Bound from the "Notifications" configuration section (ADR-0040).</summary>
public class NotificationOptions
{
    public const string SectionName = "Notifications";

    /// <summary>
    /// The global switch: off sends nothing, on any channel, to anyone, without a code change
    /// (<c>Notifications__Enabled=false</c>). Checked as each notification is delivered, in one place
    /// (<see cref="NotificationDispatcher"/>). Sign-in links aren't notifications, and still go.
    /// </summary>
    public bool Enabled { get; set; } = true;

    /// <summary>Only an explicit true permits delivery. Keys are the notification record names.</summary>
    public Dictionary<string, Dictionary<DeliveryChannel, bool>> Routes { get; set; } = new(StringComparer.OrdinalIgnoreCase);

    public bool Allows(string kind, DeliveryChannel channel) =>
        Enabled && Routes.TryGetValue(kind, out var route) && route.GetValueOrDefault(channel);
}
