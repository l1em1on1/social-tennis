namespace SocialTennis.Api.Domain;

/// <summary>
/// One for each session, since a session is one browser's (ADR-0040). It outlives a session that merely expired:
/// whoever isn't opening the app is who it's for. Nothing ties such a device to the next session on the same browser,
/// so the web must send its subscription again once someone signs in there: until it does, signing out or turning it
/// off doesn't find the device.
/// </summary>
public class PushDevice
{
    /// <summary>The push services' own are a few hundred characters.</summary>
    public const int MaxEndpointLength = 2000;

    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    /// <summary>Null once the nightly clean-up has deleted that session, expired.</summary>
    public Guid? SessionTokenId { get; set; }

    public SessionToken? SessionToken { get; set; }

    /// <summary>Whoever has it could try to send to the device, so it's never logged.</summary>
    public required string Endpoint { get; set; }

    /// <summary>Base64url, as its browser gives it (p256dh).</summary>
    public required string PublicKey { get; set; }

    /// <summary>The secret its browser shares for the encryption, base64url (<c>auth</c>).</summary>
    public required string AuthSecret { get; set; }
}
