using System.Buffers.Text;
using System.Security.Cryptography;
using Microsoft.Extensions.Options;

namespace SocialTennis.Api.Notifications;

public class PushOptions
{
    public const string SectionName = "Push";

    /// <summary>
    /// Signs every push (RFC 8292, "VAPID"): P-256, as PKCS#8 in base64. The README says how to make one. Empty: push
    /// is off.
    /// A new one stops every device turned on with the old one, until it's turned on again.
    /// </summary>
    public string SigningKey { get; set; } = "";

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
