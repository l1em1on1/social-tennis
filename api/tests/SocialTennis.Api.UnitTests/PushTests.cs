using System.Security.Cryptography;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.UnitTests;

/// <summary>Which addresses a push may go to, and which keys may sign one.</summary>
public class PushTests
{
    [Theory]
    [InlineData("https://fcm.googleapis.com/fcm/send/abc", true)]
    [InlineData("https://updates.push.services.mozilla.com/wpush/v2/abc", true)]
    [InlineData("https://web.push.apple.com/abc", true)]
    [InlineData("https://wns2-par02p.notify.windows.com/w/?token=abc", true)]
    [InlineData("http://fcm.googleapis.com/fcm/send/abc", false)]
    [InlineData("https://fcm.googleapis.com:8443/fcm/send/abc", false)]
    [InlineData("https://someone@fcm.googleapis.com/fcm/send/abc", false)]
    [InlineData("https://fcm.googleapis.com.example.test/abc", false)]
    [InlineData("https://notfcm.googleapis.com/abc", false)]
    [InlineData("https://evilpush.apple.com/abc", false)]
    [InlineData("https://localhost/abc", false)]
    [InlineData("/fcm/send/abc", false)]
    [InlineData(null, false)]
    public void Only_a_browsers_push_service_is_sent_to(string? address, bool served) =>
        Assert.Equal(served, PushServices.Serves(address));

    [Fact]
    public void A_signing_key_is_p256_or_there_is_none()
    {
        Assert.True(Check("").Succeeded);
        Assert.True(Check(KeyOn(ECCurve.NamedCurves.nistP256)).Succeeded);
        Assert.True(Check(KeyOn(ECCurve.NamedCurves.nistP384)).Failed);
        Assert.True(Check("not a key").Failed);
        Assert.True(Check("AAAA").Failed);
    }

    private static Microsoft.Extensions.Options.ValidateOptionsResult Check(string key) =>
        new PushOptionsValidator().Validate(null, new PushOptions { SigningKey = key });

    private static string KeyOn(ECCurve curve)
    {
        using var key = ECDsa.Create(curve);
        return Convert.ToBase64String(key.ExportPkcs8PrivateKey());
    }
}
