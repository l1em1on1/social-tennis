using System.Buffers.Text;
using System.Security.Cryptography;
using Microsoft.Extensions.Options;

namespace SocialTennis.Api.Notifications;

/// <summary>Bound from the "Push" configuration section.</summary>
public class PushOptions
{
    public const string SectionName = "Push";

    /// <summary>
    /// The private key that signs every push, so a push service knows they're all from this app (RFC 8292, "VAPID"):
    /// P-256, as PKCS#8 in base64. The README says how to make one. Empty: push is off, and nothing else changes.
    /// </summary>
    /// <remarks>A new one stops every device that was turned on with the old one, until it's turned on again.</remarks>
    public string SigningKey { get; set; } = "";

    /// <summary>Both halves of <see cref="SigningKey"/>, or null when there's none.</summary>
    /// <exception cref="FormatException">It isn't base64.</exception>
    /// <exception cref="CryptographicException">It isn't a P-256 private key.</exception>
    public PushKeys? Keys()
    {
        if (string.IsNullOrWhiteSpace(SigningKey))
        {
            return null;
        }

        using var key = ECDsa.Create();
        key.ImportPkcs8PrivateKey(Convert.FromBase64String(SigningKey), out _);
        var parameters = key.ExportParameters(includePrivateParameters: true);
        if (parameters.Curve.Oid.Value != ECCurve.NamedCurves.nistP256.Oid.Value)
        {
            throw new CryptographicException("The key isn't on the P-256 curve.");
        }

        // The uncompressed point a browser takes as its applicationServerKey: 4, then x and y.
        byte[] point = [4, .. parameters.Q.X!, .. parameters.Q.Y!];
        return new PushKeys(Base64Url.EncodeToString(point), Base64Url.EncodeToString(parameters.D!));
    }
}

/// <summary>The signing key's two halves, base64url, as browsers and the push library take them.</summary>
/// <param name="Public">Given to a browser as it turns push on, which then takes pushes from its holder alone.</param>
public sealed record PushKeys(string Public, string Private)
{
    /// <summary>Without the private half: a record's own would print it.</summary>
    public override string ToString() => $"PushKeys {{ Public = {Public} }}";
}

/// <summary>A key that can't sign stops the app starting, rather than failing each push.</summary>
public sealed class PushOptionsValidator : IValidateOptions<PushOptions>
{
    public ValidateOptionsResult Validate(string? name, PushOptions options)
    {
        try
        {
            options.Keys();
            return ValidateOptionsResult.Success;
        }
        catch (Exception exception) when (exception is FormatException or CryptographicException)
        {
            return ValidateOptionsResult.Fail(
                "Push:SigningKey must be a P-256 private key, as PKCS#8 in base64 (README, \"Push notifications\"), or empty for no push.");
        }
    }
}
