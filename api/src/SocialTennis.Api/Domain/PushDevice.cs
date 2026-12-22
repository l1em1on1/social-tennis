namespace SocialTennis.Api.Domain;

/// <summary>
/// A phone or browser a User asked to be told on (ADR-0040): where its browser's push service takes messages for it, and
/// the keys that encrypt them, so that only the device can read one. One for each session, since a session is one browser's.
/// </summary>
/// <remarks>
/// It goes when they sign out on it or turn it off there, when its push service says it has gone, and with the User. It
/// outlives a session that merely expired: whoever isn't opening the app is who it's for, and what it shows names
/// nobody (<see cref="Notifications.NotificationMessage.LockScreen"/>). Nothing here ties such a device to the next session
/// on the same browser, so the web must send the browser's subscription again (<c>SetPushDevice</c>) once someone signs in
/// there: until it does, signing out or turning it off doesn't find the device.
/// </remarks>
public class PushDevice
{
    /// <summary>The longest <see cref="Endpoint"/> kept: the push services' own are a few hundred characters.</summary>
    public const int MaxEndpointLength = 2000;

    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    /// <summary>The session that turned it on; null once the nightly clean-up has deleted that one, expired.</summary>
    public Guid? SessionTokenId { get; set; }

    public SessionToken? SessionToken { get; set; }

    /// <summary>Its address at the push service. Whoever has it could try to send to the device, so it's never logged.</summary>
    public required string Endpoint { get; set; }

    /// <summary>The device's public key, base64url, as its browser gives it (<c>p256dh</c>).</summary>
    public required string PublicKey { get; set; }

    /// <summary>The secret its browser shares for the encryption, base64url (<c>auth</c>).</summary>
    public required string AuthSecret { get; set; }
}
