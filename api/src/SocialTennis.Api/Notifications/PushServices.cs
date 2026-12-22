namespace SocialTennis.Api.Notifications;

/// <summary>
/// The push services browsers use. A device's address comes from its browser, and the API sends to it, so only an
/// address at one of these is taken: any other could point the API at something else.
/// </summary>
public static class PushServices
{
    /// <summary>Chrome and Android's, Firefox's, Apple's (Safari and every iPhone browser) and Edge's.</summary>
    private static readonly string[] Hosts =
        ["fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];

    /// <summary>An https address on the usual port, at one of the services or a host under it.</summary>
    public static bool Serves(string? address) =>
        Uri.TryCreate(address, UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps
        && uri.IsDefaultPort
        && uri.UserInfo.Length == 0
        && Hosts.Any(host => uri.IdnHost.Equals(host, StringComparison.OrdinalIgnoreCase)
            || uri.IdnHost.EndsWith($".{host}", StringComparison.OrdinalIgnoreCase));
}
